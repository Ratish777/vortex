import re
from typing import Any

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo import ReturnDocument

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.main import app


class FakeCursor:
    """Minimal async cursor supporting sort and to_list for unit tests."""

    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, field: str, direction: int) -> "FakeCursor":
        self._docs.sort(key=lambda d: d.get(field), reverse=(direction < 0))
        return self

    async def to_list(self, length: int = 100) -> list[dict[str, Any]]:
        return self._docs[:length]


class FakeCollection:
    """In-memory Mongo-like collection for fast, isolated unit tests."""

    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []

    def _matches(self, doc: dict[str, Any], filt: dict[str, Any]) -> bool:
        for k, v in filt.items():
            if isinstance(v, dict) and "$regex" in v:
                flags = re.IGNORECASE if "i" in v.get("$options", "") else 0
                if not re.search(v["$regex"], str(doc.get(k, "")), flags):
                    return False
            elif doc.get(k) != v:
                return False
        return True

    async def find_one(self, filt: dict[str, Any]) -> dict[str, Any] | None:
        for d in self.docs:
            if self._matches(d, filt):
                return dict(d)
        return None

    def find(self, filt: dict[str, Any]) -> FakeCursor:
        matched = [dict(d) for d in self.docs if self._matches(d, filt)]
        return FakeCursor(matched)

    async def insert_one(self, doc: dict[str, Any]) -> Any:
        copy = dict(doc)
        copy.setdefault("_id", ObjectId())
        self.docs.append(copy)
        return type("InsertResult", (), {"inserted_id": copy["_id"]})()

    async def find_one_and_update(
        self,
        filt: dict[str, Any],
        update: dict[str, Any],
        return_document: ReturnDocument = ReturnDocument.AFTER,
    ) -> dict[str, Any] | None:
        for d in self.docs:
            if self._matches(d, filt):
                for key, val in update.get("$set", {}).items():
                    if "." in key:
                        parent, child = key.split(".", 1)
                        d.setdefault(parent, {})[child] = val
                    else:
                        d[key] = val
                return dict(d)
        return None

    async def delete_one(self, filt: dict[str, Any]) -> None:
        for i, d in enumerate(self.docs):
            if self._matches(d, filt):
                self.docs.pop(i)
                return

    async def delete_many(self, filt: dict[str, Any]) -> Any:
        before = len(self.docs)
        self.docs = [d for d in self.docs if not self._matches(d, filt)]
        return type("DeleteResult", (), {"deleted_count": before - len(self.docs)})()


class FakeDB:
    """Minimal fake Motor database."""

    def __init__(self) -> None:
        self._cols: dict[str, FakeCollection] = {
            "users": FakeCollection(),
            "desks": FakeCollection(),
        }

    def __getattr__(self, name: str) -> FakeCollection:
        if name.startswith("_"):
            raise AttributeError(name)
        return self._cols.setdefault(name, FakeCollection())

    def __getitem__(self, name: str) -> FakeCollection:
        return self._cols.setdefault(name, FakeCollection())


def _make_client(fake_db: FakeDB, current_user: dict[str, AuthenticatedUser]) -> TestClient:
    app.dependency_overrides[get_db] = lambda: fake_db
    app.dependency_overrides[get_current_user] = lambda: current_user["user"]
    return TestClient(app)


def test_unauthenticated_requests_return_401() -> None:
    app.dependency_overrides.clear()
    client = TestClient(app)
    assert client.get("/me").status_code == 401
    assert client.get("/desks").status_code == 401


def test_auth_verify_me_and_settings() -> None:
    db = FakeDB()
    state = {"user": AuthenticatedUser(uid="user-a", email="a@uni.edu", name="Alice")}
    client = _make_client(db, state)
    try:
        res = client.post("/auth/verify")
        assert res.status_code == 200
        assert res.json()["firebase_uid"] == "user-a"

        patch_me = client.patch("/me", json={"college": "MIT", "course": "CS"})
        assert patch_me.status_code == 200
        assert patch_me.json()["college"] == "MIT"

        patch_settings = client.patch("/settings", json={"appearance": "dark"})
        assert patch_settings.status_code == 200
        assert patch_settings.json()["appearance"] == "dark"
    finally:
        app.dependency_overrides.clear()


def test_desks_crud_and_f3_ownership_isolation() -> None:
    db = FakeDB()
    state = {"user": AuthenticatedUser(uid="user-a", email="a@uni.edu", name="Alice")}
    client = _make_client(db, state)
    try:
        # User A creates two Desks
        d1 = client.post("/desks", json={"title": "Linear Algebra", "description": "MIT 18.06"})
        d2 = client.post("/desks", json={"title": "Operating Systems"})
        assert d1.status_code == 201
        assert d2.status_code == 201
        desk_id = d1.json()["id"]

        # Search filter works
        listed = client.get("/desks", params={"q": "linear"})
        assert listed.status_code == 200
        assert [d["title"] for d in listed.json()] == ["Linear Algebra"]

        # Switch to User B: must see zero Desks and get 404 on User A's Desk (F3)
        state["user"] = AuthenticatedUser(uid="user-b", email="b@uni.edu", name="Bob")
        assert client.get("/desks").json() == []
        assert client.get(f"/desks/{desk_id}").status_code == 404
        assert client.patch(f"/desks/{desk_id}", json={"title": "Hacked"}).status_code == 404
        assert client.delete(f"/desks/{desk_id}").status_code == 404

        # Switch back to User A: update and delete succeed
        state["user"] = AuthenticatedUser(uid="user-a", email="a@uni.edu", name="Alice")
        upd = client.patch(f"/desks/{desk_id}", json={"title": "Linear Algebra II"})
        assert upd.status_code == 200
        assert upd.json()["title"] == "Linear Algebra II"

        assert client.delete(f"/desks/{desk_id}").status_code == 204
        assert client.get(f"/desks/{desk_id}").status_code == 404
    finally:
        app.dependency_overrides.clear()
