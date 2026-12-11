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


class P6FakeLLM(LLM):
    provider_name = "fake-p6-gemini"
    mode = "online"

    async def generate_light(self, prompt: str) -> str:
        return "summary"

    async def generate_main(self, system: str, prompt: str) -> str:
        low = prompt.lower()
        if "mind map" in low:
            # Return depth 6 to verify clamp_mindmap_depth enforces max depth 4
            return json.dumps(
                {
                    "label": "Graphs",
                    "children": [
                        {
                            "label": "Shortest Paths",
                            "children": [
                                {
                                    "label": "Dijkstra",
                                    "children": [
                                        {
                                            "label": "Binary Heap",
                                            "children": [{"label": "Depth 5", "children": [{"label": "Depth 6"}]}],
                                        }
                                    ],
                                }
                            ],
                        }
                    ],
                }
            )
        if "infographic" in low:
            return json.dumps(
                {
                    "title": "Dijkstra Visual Brief",
                    "key_stats": [{"label": "Time", "value": "O((V+E) log V)"}],
                    "steps": [{"title": "Init", "text": "Set dist[src] = 0"}],
                    "comparisons": [{"item": "Dijkstra vs Bellman-Ford", "points": ["Non-negative weights"]}],
                    "takeaways": ["Use a min-heap for sparse graphs"],
                }
            )
        if "formulas" in low:
            return json.dumps(
                {
                    "groups": [
                        {
                            "topic": "Graph Algorithms",
                            "formulas": [
                                {
                                    "name": "Dijkstra Complexity",
                                    "latex": r"T = O((V + E)\log V)",
                                    "variables": [{"symbol": "V", "meaning": "Vertices"}],
                                    "when_to_use": "Non-negative edge weights",
                                    "example": "Road networks",
                                }
                            ],
                        }
                    ]
                }
            )
        if "podcast script" in low:
            return json.dumps(
                {
                    "turns": [
                        {"speaker": "A", "text": "Today we cover Dijkstra's algorithm."},
                        {"speaker": "B", "text": "And why a binary heap keeps it fast!"},
                    ]
                }
            )
        return "{}"

    async def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        yield "{}"

    async def health_check(self) -> ProviderHealth:
        return ProviderHealth("fake", "Fake", "llm", "online", True, "ok")


def _tree_depth(node: dict) -> int:
    kids = node.get("children") or []
    if not kids:
        return 1
    return 1 + max(_tree_depth(k) for k in kids)


def test_p6_mindmap_infographic_formulas_audio_and_stt(tmp_path: Path) -> None:
    db = FakeDB()
    store = LocalFileStore(tmp_path / "files")
    state = {"user": AuthenticatedUser(uid="user-p6", email="p6@uni.edu", name="Student")}
    embedder = SemanticTestEmbedder()
    llm = P6FakeLLM()

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_file_store] = lambda: store

    try:
        client = TestClient(app)

        desk_id = client.post("/desks", json={"title": "Algorithms P6"}).json()["id"]
        doc_bytes = b"# Chapter 1: Shortest Paths\n\nDijkstra runs in $$T = O((V+E)\\log V)$$ using a binary heap.\n"
        up = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("graphs.md", doc_bytes, "text/markdown")},
        )
        assert up.status_code == 202

        runner = MongoJobRunner(db)  # type: ignore[arg-type]
        ijob = asyncio.run(runner.claim_next("worker-p6"))
        assert ijob is not None
        asyncio.run(
            run_ingest_job(
                job=ijob,
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=AtlasVectorStore(db),  # type: ignore[arg-type]
                runner=runner,
                worker_id="worker-p6",
                embedder=embedder,
            )
        )

        chapter_id = client.get(f"/desks/{desk_id}/outline").json()["tree"][0]["id"]

        # 1. Mind map (depth <= 4 enforced)
        mm = client.post(f"/desks/{desk_id}/studio/mindmap", json={"chapter_id": chapter_id})
        assert mm.status_code == 202
        mm_id = mm.json()["item"]["id"]
        j_mm = asyncio.run(runner.claim_next("worker-p6"))
        assert j_mm is not None
        asyncio.run(run_studio_job(job=j_mm, db=db, runner=runner, worker_id="w", file_store=store, llm_client=llm))  # type: ignore[arg-type]
        mm_item = client.get(f"/studio/{mm_id}").json()
        assert _tree_depth(mm_item["content"]) <= 4

        # 2. Infographic
        ig = client.post(f"/desks/{desk_id}/studio/infographic", json={"chapter_id": chapter_id})
        assert ig.status_code == 202
        ig_id = ig.json()["item"]["id"]
        j_ig = asyncio.run(runner.claim_next("worker-p6"))
        assert j_ig is not None
        asyncio.run(run_studio_job(job=j_ig, db=db, runner=runner, worker_id="w", file_store=store, llm_client=llm))  # type: ignore[arg-type]
        assert client.get(f"/studio/{ig_id}").json()["content"]["title"] == "Dijkstra Visual Brief"

        # 3. Formula sheet
        fm = client.post(f"/desks/{desk_id}/studio/formulas", json={"chapter_id": chapter_id})
        assert fm.status_code == 202
        fm_id = fm.json()["item"]["id"]
        j_fm = asyncio.run(runner.claim_next("worker-p6"))
        assert j_fm is not None
        asyncio.run(run_studio_job(job=j_fm, db=db, runner=runner, worker_id="w", file_store=store, llm_client=llm))  # type: ignore[arg-type]
        assert len(client.get(f"/studio/{fm_id}").json()["content"]["groups"]) == 1

        # 4. Audio overview (F8 queued job kind='audio' + persisted audio file + GET /audio)
        au = client.post(f"/desks/{desk_id}/studio/audio", json={"chapter_id": chapter_id})
        assert au.status_code == 202
        au_id = au.json()["item"]["id"]
        j_au = asyncio.run(runner.claim_next("worker-p6"))
        assert j_au is not None and j_au["kind"] == "audio"
        asyncio.run(run_studio_job(job=j_au, db=db, runner=runner, worker_id="w", file_store=store, llm_client=llm))  # type: ignore[arg-type]

        au_item = client.get(f"/studio/{au_id}").json()
        assert au_item["status"] == "ready"
        assert au_item["audio_key"].endswith((".wav", ".mp3"))
        assert len(au_item["content"]["turns"]) == 2

        audio_resp = client.get(f"/studio/{au_id}/audio")
        assert audio_resp.status_code == 200
        assert len(audio_resp.content) > 100

        # 5. STT endpoint validation
        assert client.post("/stt", content=b"").status_code == 400
        stt_ok = client.post("/stt", content=b"RIFF....", headers={"Content-Type": "audio/wav"})
        assert stt_ok.status_code == 200
        assert "text" in stt_ok.json()

        # 6. F3 cross-user isolation on audio endpoint
        state["user"] = AuthenticatedUser(uid="other-user", email="o@uni.edu", name="Other")
        assert client.get(f"/studio/{au_id}/audio").status_code == 404
    finally:
        app.dependency_overrides.clear()
