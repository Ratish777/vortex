import asyncio
import json
from pathlib import Path
from typing import AsyncIterator

from fastapi.testclient import TestClient

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.jobs.mongo_runner import MongoJobRunner
from app.main import app
from app.providers.base import LLM, ProviderHealth
from app.services.ingestion.pipeline import run_ingest_job
from app.services.studio.job_runner import run_studio_job
from app.stores.file_store import LocalFileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore
from tests.test_chat_p3 import SemanticTestEmbedder
from tests.test_ingestion_p2 import FakeDB


class StudioFakeLLM(LLM):
    provider_name = "fake-studio-gemini"
    mode = "online"

    def __init__(self) -> None:
        self.calls = 0

    async def generate_light(self, prompt: str) -> str:
        return "summary"

    async def generate_main(self, system: str, prompt: str) -> str:
        self.calls += 1
        if "flash cards" in prompt.lower():
            cards = [
                {
                    "front": f"What is concept {i}?",
                    "back": f"Explanation {i} grounded in chapter.",
                    "source_page": 1,
                }
                for i in range(1, 11)
            ]
            return json.dumps({"cards": cards})
        if "multiple-choice questions" in prompt.lower():
            qs = [
                {
                    "question": f"Quiz question {i}?",
                    "options": ["Correct A", "Wrong B", "Wrong C", "Wrong D"],
                    "answer_index": 0,
                    "explanation": "Supported by page 1.",
                    "source_page": 1,
                    "difficulty": "medium",
                    "topic": "Chapter 1",
                }
                for i in range(1, 6)
            ]
            return json.dumps({"questions": qs})
        return (
            "# Study Report\n\n"
            "## Introduction\nOverview of chapter.\n\n"
            "## Key concepts\n- Binary heaps\n\n"
            "## Summary\nFast priority queues.\n\n"
            "## Glossary\n- **Heap**: Tree-based priority queue.\n\n"
            "## Review questions\n1. Why is extract-min O(log n)?"
        )

    async def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        yield await self.generate_main(system, prompt)

    async def health_check(self) -> ProviderHealth:
        return ProviderHealth("fake", "Fake", "llm", "online", True, "ok")


def test_p5_outline_edit_studio_tools_stale_and_f3(tmp_path: Path) -> None:
    db = FakeDB()
    store = LocalFileStore(tmp_path / "files")
    state = {"user": AuthenticatedUser(uid="user-p5", email="p5@uni.edu", name="Student")}
    embedder = SemanticTestEmbedder()
    studio_llm = StudioFakeLLM()

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_file_store] = lambda: store

    try:
        client = TestClient(app)

        # 1. Create Desk and ingest a source
        desk_id = client.post("/desks", json={"title": "Data Structures P5"}).json()["id"]
        doc_bytes = (
            b"# Chapter 1: Priority Queues\n\n"
            b"A binary heap supports insert and extract-min in O(log n) time.\n\n"
            b"# Chapter 2: Hash Tables\n\n"
            b"Open addressing probes buckets deterministically.\n"
        )
        up1 = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("ds.md", doc_bytes, "text/markdown")},
        )
        assert up1.status_code == 202

        runner = MongoJobRunner(db)  # type: ignore[arg-type]
        ingest_job = asyncio.run(runner.claim_next("worker-p5"))
        assert ingest_job is not None
        asyncio.run(
            run_ingest_job(
                job=ingest_job,
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=AtlasVectorStore(db),  # type: ignore[arg-type]
                runner=runner,
                worker_id="worker-p5",
                embedder=embedder,
            )
        )

        # 2. Edit Outline (F12): rename chapter 1 and save
        outline = client.get(f"/desks/{desk_id}/outline").json()
        assert len(outline["tree"]) == 2
        tree = outline["tree"]
        tree[0]["title"] = "Ch 1: Heaps (Renamed)"
        patched_outline = client.patch(f"/desks/{desk_id}/outline", json={"tree": tree})
        assert patched_outline.status_code == 200
        assert patched_outline.json()["edited"] is True
        assert patched_outline.json()["tree"][0]["title"] == "Ch 1: Heaps (Renamed)"

        chapter_id = tree[0]["id"]

        # 3. Generate Flash Cards, Quiz, Report scoped to Chapter 1 (F8)
        item_ids: dict[str, str] = {}
        for tool in ("flashcards", "quiz", "report"):
            gen = client.post(
                f"/desks/{desk_id}/studio/{tool}",
                json={"chapter_id": chapter_id, "label": tree[0]["title"]},
            )
            assert gen.status_code == 202
            item_ids[tool] = gen.json()["item"]["id"]

            s_job = asyncio.run(runner.claim_next("worker-p5"))
            assert s_job is not None and s_job["kind"] == "studio"
            asyncio.run(
                run_studio_job(
                    job=s_job,
                    db=db,  # type: ignore[arg-type]
                    runner=runner,
                    worker_id="worker-p5",
                    llm_client=studio_llm,
                )
            )

        listed = client.get(f"/desks/{desk_id}/studio").json()
        assert len(listed) == 3
        assert all(i["status"] == "ready" and i["stale"] is False for i in listed)

        # Verify Flash Cards SM-2 + Quiz Attempt saving
        fc = client.get(f"/studio/{item_ids['flashcards']}").json()
        assert len(fc["content"]["cards"]) == 10
        cards_updated = fc["content"]["cards"]
        cards_updated[0]["repetitions"] = 1
        cards_updated[0]["interval"] = 1
        prog_fc = client.post(f"/studio/{item_ids['flashcards']}/progress", json={"cards": cards_updated})
        assert prog_fc.status_code == 200
        assert prog_fc.json()["content"]["cards"][0]["repetitions"] == 1

        prog_qz = client.post(
            f"/studio/{item_ids['quiz']}/progress",
            json={"quiz_attempt": {"score": 4, "total": 5, "weak_topics": ["Chapter 1"]}},
        )
        assert prog_qz.status_code == 200
        assert len(prog_qz.json()["attempts"]) == 1

        # Verify Report sections
        rep = client.get(f"/studio/{item_ids['report']}").json()
        assert "## Introduction" in rep["content"]["markdown"]

        # 4. Upload a 2nd source and ingest it -> all Studio items become stale (F11)
        up2 = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("extra.md", b"# Extra\n\nFibonacci heaps amortize O(1).", "text/markdown")},
        )
        assert up2.status_code == 202
        ingest2 = asyncio.run(runner.claim_next("worker-p5"))
        assert ingest2 is not None and ingest2["kind"] == "ingest"
        asyncio.run(
            run_ingest_job(
                job=ingest2,
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=AtlasVectorStore(db),  # type: ignore[arg-type]
                runner=runner,
                worker_id="worker-p5",
                embedder=embedder,
            )
        )
        stale_list = client.get(f"/desks/{desk_id}/studio").json()
        assert all(i["stale"] is True for i in stale_list)

        # 5. Regenerate one stale item -> clears stale flag
        regen = client.post(f"/studio/{item_ids['flashcards']}/regenerate")
        assert regen.status_code == 202
        r_job = asyncio.run(runner.claim_next("worker-p5"))
        assert r_job is not None and r_job["kind"] == "studio"
        asyncio.run(
            run_studio_job(
                job=r_job,
                db=db,  # type: ignore[arg-type]
                runner=runner,
                worker_id="worker-p5",
                llm_client=studio_llm,
            )
        )
        fc_after = client.get(f"/studio/{item_ids['flashcards']}").json()
        assert fc_after["stale"] is False

        # 6. F3 cross-user isolation on Studio & Outline
        state["user"] = AuthenticatedUser(uid="user-other", email="o@uni.edu", name="Other")
        assert client.get(f"/studio/{item_ids['flashcards']}").status_code == 404
        assert client.post(f"/studio/{item_ids['flashcards']}/regenerate").status_code == 404
        assert client.post(f"/desks/{desk_id}/studio/quiz", json={}).status_code == 404
        assert client.patch(f"/desks/{desk_id}/outline", json={"tree": []}).status_code == 404
    finally:
        app.dependency_overrides.clear()
