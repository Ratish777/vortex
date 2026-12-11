import asyncio
from pathlib import Path

from fastapi.testclient import TestClient
import httpx
import pytest

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.jobs.mongo_runner import MongoJobRunner
from app.main import app
from app.providers.registry import build_llm_chain
from app.services.backup import export_database_backup, export_demo_desk, restore_database_backup
from app.services.ingestion.pipeline import run_ingest_job
from app.services.safety import fetch_url_safely, validate_safe_url
from app.stores.file_store import LocalFileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore
from tests.test_chat_p3 import SemanticTestEmbedder
from tests.test_ingestion_p2 import FakeDB


def test_p7_ssrf_blocks_private_and_redirects() -> None:
    for bad in [
        "http://127.0.0.1:8000/admin",
        "http://10.0.0.5/internal",
        "http://169.254.169.254/latest/meta-data/",
        "http://localhost:27017",
        "file:///etc/passwd",
    ]:
        with pytest.raises(ValueError):
            validate_safe_url(bad)

    # Simulate a public URL (8.8.8.8) redirecting to AWS metadata IP (169.254.169.254)
    def _handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "8.8.8.8":
            return httpx.Response(302, headers={"Location": "http://169.254.169.254/latest/meta-data/"})
        return httpx.Response(200, text="ok")

    transport = httpx.MockTransport(_handler)
    with pytest.raises(ValueError, match="Blocked non-public IP"):
        fetch_url_safely("https://8.8.8.8/start", transport=transport)


def test_p7_backup_restore_export_delete_and_local_only(tmp_path: Path) -> None:
    db = FakeDB()
    store = LocalFileStore(tmp_path / "files")
    state = {"user": AuthenticatedUser(uid="user-p7", email="p7@uni.edu", name="Student")}
    embedder = SemanticTestEmbedder()

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_file_store] = lambda: store

    try:
        client = TestClient(app)

        # 1. Request ID header present on responses (F14)
        h = client.get("/health")
        assert h.status_code == 200
        assert h.headers.get("x-request-id")

        # 2. Private-address link rejected via API (F6)
        desk_id = client.post("/desks", json={"title": "Privacy & Backup Desk"}).json()["id"]
        bad_link = client.post(
            f"/desks/{desk_id}/sources/link",
            json={"url": "http://169.254.169.254/latest/meta-data/"},
        )
        assert bad_link.status_code == 400

        # 3. Seed user, source, chunks, and studio item
        client.post("/auth/verify")
        up = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("notes.md", b"# Ch 1\n\nVortex backup test.", "text/markdown")},
        )
        assert up.status_code == 202
        runner = MongoJobRunner(db)  # type: ignore[arg-type]
        job = asyncio.run(runner.claim_next("worker-p7"))
        assert job is not None
        asyncio.run(
            run_ingest_job(
                job=job,
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=AtlasVectorStore(db),  # type: ignore[arg-type]
                runner=runner,
                worker_id="worker-p7",
                embedder=embedder,
            )
        )

        # 4. Storage usage endpoint
        usage = client.get("/storage/usage")
        assert usage.status_code == 200
        assert usage.json()["desk_count"] == 1
        assert usage.json()["source_count"] == 1
        assert usage.json()["bytes_used"] > 0

        # 5. Local-only mode restricts LLM chain strictly to Ollama (F15)
        s_res = client.patch("/settings", json={"local_only": True, "privacy_accepted": True})
        assert s_res.status_code == 200
        assert s_res.json()["local_only"] is True
        local_chain = build_llm_chain(s_res.json())
        assert [p.provider_name for p in local_chain.providers] == ["ollama"]

        # 6. Backup & Restore into a fresh DB + Demo Desk export (F14)
        backup_key, archive_bytes = asyncio.run(export_database_backup(db, store))  # type: ignore[arg-type]
        assert (tmp_path / "files" / backup_key).exists()

        fresh_db = FakeDB()
        counts = asyncio.run(restore_database_backup(fresh_db, archive_bytes))  # type: ignore[arg-type]
        assert counts["desks"] == 1
        assert counts["sources"] == 1
        assert len(fresh_db.desks.docs) == 1
        assert len(fresh_db.messages.docs) >= 1

        demo = asyncio.run(export_demo_desk(db, "user-p7", desk_id))  # type: ignore[arg-type]
        assert demo["desk"]["title"] == "Privacy & Backup Desk"

        # 7. Data export & delete endpoints (F15)
        exported = client.get("/me/export")
        assert exported.status_code == 200
        assert len(exported.json()["desks"]) == 1
        assert len(exported.json()["sources"]) == 1

        hist_del = client.delete("/history")
        assert hist_del.status_code == 200
        assert db.messages.docs == []

        me_del = client.delete("/me/data")
        assert me_del.status_code == 200
        assert me_del.json()["deleted"] is True
        assert db.users.docs == []
        assert db.desks.docs == []
        assert db.sources.docs == []
    finally:
        app.dependency_overrides.clear()
