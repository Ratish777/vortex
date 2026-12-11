import asyncio
from datetime import datetime, timedelta, timezone
from pathlib import Path
import re
import time
from typing import Any

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo import ReturnDocument

from app.auth import AuthenticatedUser, get_current_user
from app.config import get_settings
from app.db import get_db
from app.jobs.mongo_runner import MongoJobRunner
from app.jobs.rq_runner import RqJobRunner
from app.main import app
from app.services.ingestion.pipeline import run_ingest_job
from app.stores.file_store import LocalFileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore, chunk_collection_name


class FakeCursor:
    def __init__(self, docs: list[dict[str, Any]], projection: dict[str, int] | None = None) -> None:
        self._docs = docs
        self._projection = projection

    def sort(self, field: str, direction: int) -> "FakeCursor":
        self._docs.sort(key=lambda d: d.get(field), reverse=(direction < 0))
        return self

    async def to_list(self, length: int = 100) -> list[dict[str, Any]]:
        out = self._docs[:length]
        if self._projection:
            keys = {k for k, v in self._projection.items() if v}
            return [{k: d[k] for k in keys if k in d} | {"_id": d.get("_id")} for d in out]
        return out


class FakeCollection:
    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []

    async def create_index(self, *args: Any, **kwargs: Any) -> str:
        return "idx"

    def _matches(self, doc: dict[str, Any], filt: dict[str, Any]) -> bool:
        for k, v in filt.items():
            if k == "$or":
                if not any(self._matches(doc, sub) for sub in v):
                    return False
            elif isinstance(v, dict):
                if "$regex" in v:
                    flags = re.IGNORECASE if "i" in v.get("$options", "") else 0
                    if not re.search(v["$regex"], str(doc.get(k, "")), flags):
                        return False
                elif "$lt" in v:
                    val = doc.get(k)
                    if val is None or not (val < v["$lt"]):
                        return False
            elif doc.get(k) != v:
                return False
        return True

    async def find_one(self, filt: dict[str, Any]) -> dict[str, Any] | None:
        for d in self.docs:
            if self._matches(d, filt):
                return dict(d)
        return None

    def find(self, filt: dict[str, Any], projection: dict[str, int] | None = None) -> FakeCursor:
        return FakeCursor([dict(d) for d in self.docs if self._matches(d, filt)], projection)

    async def count_documents(self, filt: dict[str, Any]) -> int:
        return sum(1 for d in self.docs if self._matches(d, filt))

    async def insert_one(self, doc: dict[str, Any]) -> Any:
        copy = dict(doc)
        copy.setdefault("_id", ObjectId())
        if any(d.get("_id") == copy["_id"] for d in self.docs):
            raise ValueError("Duplicate _id")
        self.docs.append(copy)
        return type("InsertResult", (), {"inserted_id": copy["_id"]})()

    async def insert_many(self, docs: list[dict[str, Any]], ordered: bool = True) -> Any:
        ids = []
        for doc in docs:
            copy = dict(doc)
            copy.setdefault("_id", ObjectId())
            if any(
                d.get("chunk_hash") == copy.get("chunk_hash")
                and d.get("source_id") == copy.get("source_id")
                for d in self.docs
            ):
                if ordered:
                    raise ValueError("Duplicate chunk")
                continue
            self.docs.append(copy)
            ids.append(copy["_id"])
        return type("InsertManyResult", (), {"inserted_ids": ids})()

    def _apply_update(self, doc: dict[str, Any], update: dict[str, Any]) -> None:
        for key, val in update.get("$set", {}).items():
            if "." in key:
                parent, child = key.split(".", 1)
                doc.setdefault(parent, {})[child] = val
            else:
                doc[key] = val
        for key, inc in update.get("$inc", {}).items():
            doc[key] = doc.get(key, 0) + inc

    async def update_one(self, filt: dict[str, Any], update: dict[str, Any]) -> None:
        for d in self.docs:
            if self._matches(d, filt):
                self._apply_update(d, update)
                return

    async def update_many(self, filt: dict[str, Any], update: dict[str, Any]) -> None:
        for d in self.docs:
            if self._matches(d, filt):
                self._apply_update(d, update)

    async def find_one_and_update(
        self,
        filt: dict[str, Any],
        update: dict[str, Any],
        sort: list[tuple[str, int]] | None = None,
        return_document: ReturnDocument = ReturnDocument.AFTER,
    ) -> dict[str, Any] | None:
        candidates = [d for d in self.docs if self._matches(d, filt)]
        if sort and candidates:
            field, direction = sort[0]
            candidates.sort(key=lambda d: d.get(field), reverse=(direction < 0))
        if not candidates:
            return None
        target = candidates[0]
        self._apply_update(target, update)
        return dict(target)

    async def delete_one(self, filt: dict[str, Any]) -> Any:
        for i, d in enumerate(self.docs):
            if self._matches(d, filt):
                self.docs.pop(i)
                return type("DeleteResult", (), {"deleted_count": 1})()
        return type("DeleteResult", (), {"deleted_count": 0})()

    async def delete_many(self, filt: dict[str, Any]) -> Any:
        before = len(self.docs)
        self.docs = [d for d in self.docs if not self._matches(d, filt)]
        return type("DeleteResult", (), {"deleted_count": before - len(self.docs)})()


class FakeDB:
    def __init__(self) -> None:
        self._cols: dict[str, FakeCollection] = {}

    def __getattr__(self, name: str) -> FakeCollection:
        if name.startswith("_"):
            raise AttributeError(name)
        return self._cols.setdefault(name, FakeCollection())

    def __getitem__(self, name: str) -> FakeCollection:
        return self._cols.setdefault(name, FakeCollection())


class CountingEmbedder:
    """Deterministic local test embedder counting API batch calls."""

    def __init__(self) -> None:
        self.calls = 0
        self.texts_embedded = 0

    async def embed_documents(self, texts: list[str], model: str, dims: int) -> list[list[float]]:
        self.calls += 1
        self.texts_embedded += len(texts)
        return [[0.01 * ((i % 10) + 1)] * dims for i, _ in enumerate(texts)]


def _build_427_plus_chunk_book() -> bytes:
    """Create a multi-chapter markdown textbook producing >= 427 unique chunks."""
    sections = []
    for ch in range(1, 11):
        sections.append(f"# Chapter {ch}: Foundations of Topic {ch}\n")
        for sec in range(1, 45):
            para = (
                f"Section {ch}.{sec}: In this detailed study unit we analyze theorem {ch}.{sec} "
                + ("with rigorous mathematical derivations and empirical observations across systems. " * 26)
                + "\n\n"
            )
            sections.append(para)
    return "".join(sections).encode("utf-8")


def test_p2_427_chunk_ingest_cache_resume_and_cascade(tmp_path: Path) -> None:
    db = FakeDB()
    store = LocalFileStore(tmp_path / "files")
    state = {"user": AuthenticatedUser(uid="user-a", email="a@uni.edu", name="Alice")}

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_file_store] = lambda: store

    try:
        client = TestClient(app)

        # 1. Create Desk
        desk_res = client.post("/desks", json={"title": "Algorithms Textbook"})
        assert desk_res.status_code == 201
        desk_id = desk_res.json()["id"]

        # 2. Validation safety checks (F6)
        bad_ext = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("malware.exe", b"MZ123", "application/octet-stream")},
        )
        assert bad_ext.status_code == 400

        bad_pdf = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("fake.pdf", b"not-a-pdf-header", "application/pdf")},
        )
        assert bad_pdf.status_code == 400

        ssrf = client.post(
            f"/desks/{desk_id}/sources/link",
            json={"url": "http://127.0.0.1:8000/secret"},
        )
        assert ssrf.status_code == 400

        # 3. Upload a >= 427-chunk book and run full staged ingestion
        book_bytes = _build_427_plus_chunk_book()
        up1 = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("textbook.md", book_bytes, "text/markdown")},
        )
        assert up1.status_code == 202
        job1_id = up1.json()["job_id"]
        source1_id = up1.json()["source"]["id"]

        runner = MongoJobRunner(db)  # type: ignore[arg-type]
        vector_store = AtlasVectorStore(db)  # type: ignore[arg-type]
        embedder = CountingEmbedder()

        t0 = time.perf_counter()
        job1 = asyncio.run(runner.claim_next("worker-1"))
        assert job1 is not None
        metrics1 = asyncio.run(
            run_ingest_job(
                job=job1,
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=vector_store,
                runner=runner,
                worker_id="worker-1",
                embedder=embedder,
            )
        )
        elapsed1 = time.perf_counter() - t0
        print(f"[P2] First 427+ chunk ingest: chunks={metrics1['chunks_total']}, embed_calls={metrics1['api_embed_calls']}, time={elapsed1:.3f}s")

        assert metrics1["chunks_total"] >= 427
        assert metrics1["api_embed_calls"] > 0

        job1_out = client.get(f"/jobs/{job1_id}").json()
        assert job1_out["status"] == "completed"
        assert all(s["status"] == "completed" for s in job1_out["stages"])

        outline_out = client.get(f"/desks/{desk_id}/outline").json()
        assert len(outline_out["tree"]) == 10
        assert db.messages.docs, "Expected auto-overview message after first source"

        # 4. Re-upload exact same book -> 0 embedding calls via parse_cache + embedding_cache
        embedder.calls = 0
        up2 = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("textbook_copy.md", book_bytes, "text/markdown")},
        )
        assert up2.status_code == 202
        job2 = asyncio.run(runner.claim_next("worker-1"))
        assert job2 is not None
        t1 = time.perf_counter()
        metrics2 = asyncio.run(
            run_ingest_job(
                job=job2,
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=vector_store,
                runner=runner,
                worker_id="worker-1",
                embedder=embedder,
            )
        )
        elapsed2 = time.perf_counter() - t1
        print(f"[P2] Re-upload cache hit: chunks={metrics2['chunks_total']}, embed_calls={metrics2['api_embed_calls']}, time={elapsed2:.3f}s")
        assert metrics2["api_embed_calls"] == 0

        # 5. Simulate mid-job worker crash and resume on expired lock (F2)
        small_book = b"# Chapter 1: Resume\n\n" + ("Resumable ingestion paragraph. " * 200).encode("utf-8")
        up3 = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("resume_test.md", small_book, "text/markdown")},
        )
        assert up3.status_code == 202
        job3_oid = ObjectId(up3.json()["job_id"])
        # Simulate worker-dead claiming and crashing after "validated" with expired lock
        claimed_dead = asyncio.run(runner.claim_next("worker-dead"))
        assert claimed_dead is not None
        asyncio.run(runner.update_stage(job3_oid, "validated", "completed", 0.2, worker_id="worker-dead"))
        asyncio.run(
            db.jobs.update_one(
                {"_id": job3_oid},
                {"$set": {"locked_until": datetime.now(timezone.utc) - timedelta(seconds=10)}},
            )
        )
        resumed = asyncio.run(runner.claim_next("worker-alive"))
        assert resumed is not None
        assert resumed["_id"] == job3_oid
        assert resumed["attempts"] == 2
        asyncio.run(
            run_ingest_job(
                job=resumed,
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=vector_store,
                runner=runner,
                worker_id="worker-alive",
                embedder=embedder,
            )
        )
        assert client.get(f"/jobs/{job3_oid}").json()["status"] == "completed"

        # 6. F3 cross-user isolation on sources and jobs
        state["user"] = AuthenticatedUser(uid="user-b", email="b@uni.edu", name="Bob")
        assert client.get(f"/jobs/{job1_id}").status_code == 404
        assert client.get(f"/desks/{desk_id}/jobs").status_code == 404
        assert client.get(f"/desks/{desk_id}/sources").status_code == 404
        assert client.delete(f"/sources/{source1_id}").status_code == 404

        # 7. F11 cascade delete on Desk
        state["user"] = AuthenticatedUser(uid="user-a", email="a@uni.edu", name="Alice")
        storage_keys = [s["storage_key"] for s in db.sources.docs if s.get("storage_key")]
        assert len(storage_keys) == 3

        del_res = client.delete(f"/desks/{desk_id}")
        assert del_res.status_code == 204

        chunk_col = chunk_collection_name(get_settings().embed_key)
        assert db.desks.docs == []
        assert db.sources.docs == []
        assert db.jobs.docs == []
        assert db.outline.docs == []
        assert db.messages.docs == []
        assert db[chunk_col].docs == []
        for k in storage_keys:
            assert not (tmp_path / "files" / k).exists()
    finally:
        app.dependency_overrides.clear()


def test_signed_confirm_upload_and_rq_runner(tmp_path: Path) -> None:
    db = FakeDB()
    store = LocalFileStore(tmp_path / "files")
    state = {"user": AuthenticatedUser(uid="user-s3", email="s3@uni.edu", name="S3")}

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_file_store] = lambda: store

    try:
        client = TestClient(app)
        desk_id = client.post("/desks", json={"title": "Signed Upload Desk"}).json()["id"]

        up_url = client.post(
            f"/desks/{desk_id}/sources/upload-url",
            json={"filename": "chapter1.md", "mime": "text/markdown"},
        )
        assert up_url.status_code == 200
        storage_key = up_url.json()["storage_key"]

        # Simulate client PUT to storage, then confirm-upload
        asyncio.run(store.save(storage_key, b"# Signed\n\nDirect R2 upload body.", "text/markdown"))
        confirmed = client.post(
            f"/desks/{desk_id}/sources/confirm-upload",
            json={"storage_key": storage_key, "filename": "chapter1.md", "mime": "text/markdown"},
        )
        assert confirmed.status_code == 202
        assert confirmed.json()["source"]["storage_key"] == storage_key

        # Cross-user / path-prefix tampering rejected with 403
        bad = client.post(
            f"/desks/{desk_id}/sources/confirm-upload",
            json={"storage_key": "users/other/desks/x/secret.md", "filename": "secret.md"},
        )
        assert bad.status_code == 403

        # RqJobRunner shares MongoDB job schema cleanly
        rq = RqJobRunner(db, redis_url="")  # type: ignore[arg-type]
        job = asyncio.run(rq.enqueue(user_id="user-s3", desk_id=desk_id, kind="ingest"))
        assert job["status"] == "queued"
    finally:
        app.dependency_overrides.clear()
