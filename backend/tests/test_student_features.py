import asyncio
from pathlib import Path
from unittest.mock import patch

from bson import ObjectId
from fastapi.testclient import TestClient

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.jobs.mongo_runner import MongoJobRunner
from app.main import app
from app.routers.chat import get_chat_llm, get_query_embedder
from app.services.ingestion.parsing import parse_file_bytes
from app.services.ingestion.pipeline import run_ingest_job
from app.services.safety import validate_uploaded_file
from app.stores.file_store import LocalFileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore
from tests.test_chat_p3 import SemanticTestEmbedder
from tests.test_ingestion_p2 import FakeDB


class ModeAwareFakeLLM:
    """Capture system instruction and prompt to verify study modes and conversation context."""

    provider_name = "mode-fake-llm"

    def __init__(self) -> None:
        self.calls: list[dict[str, str]] = []

    async def generate_light(self, prompt: str) -> str:
        return prompt.splitlines()[-1].replace("user:", "").strip()

    async def generate_main(self, system: str, prompt: str) -> str:
        self.calls.append({"system": system, "prompt": prompt})
        if "STEP-BY-STEP SOLVER" in system:
            return "Step 1: Identify Newton's second law $$F = m a$$ [1]. Try solving for a."
        if "LIVE QUIZ ME" in system:
            return "Question 1: State Newton's second law from your notes [1]."
        if "FEYNMAN CHECK" in system:
            return "What you explained accurately: force scales with acceleration [1]."
        return "Standard grounded answer [1]."

    async def stream_main(self, system: str, prompt: str):
        yield await self.generate_main(system, prompt)


def test_image_validation_vision_parse_page_viewer_and_chat_modes(tmp_path: Path) -> None:
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"fake-png-payload"
    ext, mime = validate_uploaded_file("whiteboard.png", png_bytes, max_upload_mb=10)
    assert ext == ".png" and mime == "image/png"

    try:
        validate_uploaded_file("bad.jpg", b"NOT_A_JPEG", max_upload_mb=10)
        raise AssertionError("Expected ValueError for invalid JPEG magic bytes")
    except ValueError as exc:
        assert "Invalid JPEG" in str(exc)

    db = FakeDB()
    store = LocalFileStore(tmp_path / "files")
    state = {"user": AuthenticatedUser(uid="user-s", email="s@uni.edu", name="Student")}
    embedder = SemanticTestEmbedder()
    llm = ModeAwareFakeLLM()

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_file_store] = lambda: store
    app.dependency_overrides[get_query_embedder] = lambda: embedder
    app.dependency_overrides[get_chat_llm] = lambda: llm

    try:
        client = TestClient(app)
        desk_id = client.post(
            "/desks",
            json={"title": "Physics Notes", "emoji": "⚛️", "category": "Science"},
        ).json()["id"]

        with patch(
            "app.services.ingestion.parsing._ocr_image_bytes",
            return_value="Whiteboard Notes: Force equals mass times acceleration.\n$$F = m a$$",
        ):
            parsed = parse_file_bytes(
                filename="whiteboard.png",
                data=png_bytes,
                temp_path=tmp_path / "tmp.png",
            )
            assert len(parsed["pages"]) == 1
            assert "Newton" in parsed["pages"][0]["text"] or "Force equals mass" in parsed["pages"][0]["text"]
            assert parsed["pages"][0]["formulas"] == ["$$F = m a$$"]

            up_res = client.post(
                f"/desks/{desk_id}/sources/file",
                files={"file": ("whiteboard.png", png_bytes, "image/png")},
            )
            assert up_res.status_code == 202, up_res.text
            payload = up_res.json()
            source_id = payload["source"]["id"]
            job_id = payload["job_id"]

            async def _run_job() -> None:
                runner = MongoJobRunner(db)
                job = await db.jobs.find_one({"_id": ObjectId(job_id)})
                await run_ingest_job(
                    job=job,
                    db=db,
                    file_store=store,
                    vector_store=AtlasVectorStore(db),
                    runner=runner,
                    worker_id="test-worker",
                    embedder=embedder,
                )

            asyncio.run(_run_job())

        # Citation page reader + image preview endpoints
        page_res = client.get(f"/sources/{source_id}/page/1")
        assert page_res.status_code == 200, page_res.text
        page_json = page_res.json()
        assert page_json["source_name"] == "whiteboard.png"
        assert "Force equals mass" in page_json["full_text"]
        assert page_json["has_preview_image"] is True

        img_res = client.get(f"/sources/{source_id}/page/1/image")
        assert img_res.status_code == 200
        assert img_res.content == png_bytes

        # Cross-user isolation on citation page endpoint
        state["user"] = AuthenticatedUser(uid="other-user", email="o@uni.edu", name="Other")
        assert client.get(f"/sources/{source_id}/page/1").status_code == 404
        assert client.get(f"/sources/{source_id}/page/1/image").status_code == 404
        state["user"] = AuthenticatedUser(uid="user-s", email="s@uni.edu", name="Student")

        # Interactive Chat Study Modes
        r1 = client.post(
            f"/desks/{desk_id}/chat",
            json={"message": "Solve force problem", "mode": "step_by_step", "stream": False},
        )
        assert r1.status_code == 200
        assert "Step 1" in r1.json()["assistant_message"]["content"]

        r2 = client.post(
            f"/desks/{desk_id}/chat",
            json={"message": "Quiz me", "mode": "quiz_me", "stream": False},
        )
        assert r2.status_code == 200
        assert "Question 1" in r2.json()["assistant_message"]["content"]
        assert "Recent Conversation:" in llm.calls[-1]["prompt"]

        r3 = client.post(
            f"/desks/{desk_id}/chat",
            json={"message": "Force pushes objects faster", "mode": "feynman", "stream": False},
        )
        assert r3.status_code == 200
        assert "accurately" in r3.json()["assistant_message"]["content"]

        # Source rename & exclude/include toggle in chat retrieval
        ren_res = client.patch(f"/sources/{source_id}", json={"name": "Lecture 1 Whiteboard"})
        assert ren_res.status_code == 200, ren_res.text
        assert ren_res.json()["name"] == "Lecture 1 Whiteboard"

        excl_res = client.patch(f"/sources/{source_id}", json={"included": False})
        assert excl_res.status_code == 200
        assert excl_res.json()["included"] is False
        r4 = client.post(
            f"/desks/{desk_id}/chat",
            json={"message": "What is Newton's second law?", "mode": "normal", "stream": False},
        )
        assert r4.status_code == 200
        assert r4.json()["assistant_message"]["content"] == "Not found in your sources."

        incl_res = client.patch(f"/sources/{source_id}", json={"included": True})
        assert incl_res.status_code == 200
        assert incl_res.json()["included"] is True
        r5 = client.post(
            f"/desks/{desk_id}/chat",
            json={"message": "Force pushes objects faster", "mode": "feynman", "stream": False},
        )
        assert r5.status_code == 200
        assert r5.json()["assistant_message"]["citations"][0]["source_name"] == "Lecture 1 Whiteboard"

        state["user"] = AuthenticatedUser(uid="other-user", email="o@uni.edu", name="Other")
        assert client.patch(f"/sources/{source_id}", json={"name": "Hacked"}).status_code == 404
        state["user"] = AuthenticatedUser(uid="user-s", email="s@uni.edu", name="Student")
    finally:
        app.dependency_overrides.clear()
