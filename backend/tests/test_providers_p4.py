import asyncio
from pathlib import Path
from typing import AsyncIterator

from fastapi.testclient import TestClient

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.jobs.mongo_runner import MongoJobRunner
from app.main import app
from app.providers.base import LLM, ProviderHealth
from app.providers.registry import FailoverLLM
from app.routers.chat import get_chat_llm, get_query_embedder
from app.services.ingestion.pipeline import run_ingest_job, run_reembed_job
from app.services.limiter import CentralLimiter, RetryableProviderError, TokenBucket, get_limiter
from app.stores.file_store import LocalFileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore, chunk_collection_name
from tests.test_chat_p3 import SemanticTestEmbedder
from tests.test_ingestion_p2 import FakeDB


class DisabledGeminiStub(LLM):
    provider_name = "gemini"
    mode = "online"

    async def generate_light(self, prompt: str) -> str:
        raise RuntimeError("Gemini disabled (503)")

    async def generate_main(self, system: str, prompt: str) -> str:
        raise RuntimeError("Gemini disabled (503)")

    async def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        raise RuntimeError("Gemini disabled (503)")
        yield ""

    async def health_check(self) -> ProviderHealth:
        return ProviderHealth("gemini", "Gemini", "llm", "online", False, "disabled")


class FallbackOpenRouterStub(LLM):
    provider_name = "openrouter"
    mode = "online"

    def __init__(self) -> None:
        self.main_calls = 0

    async def generate_light(self, prompt: str) -> str:
        if "Pick the" in prompt:
            return "0"
        return "dijkstra"

    async def generate_main(self, system: str, prompt: str) -> str:
        self.main_calls += 1
        return "Dijkstra runs in O((V + E) log V) via fallback [1]."

    async def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        yield await self.generate_main(system, prompt)

    async def health_check(self) -> ProviderHealth:
        return ProviderHealth("openrouter", "OpenRouter", "llm", "online", True, "ok")


def test_p4_failover_circuit_breaker_and_cache() -> None:
    limiter = CentralLimiter()
    gemini = DisabledGeminiStub()
    openrouter = FallbackOpenRouterStub()
    chain = FailoverLLM([gemini, openrouter], limiter=limiter)

    # First call fails Gemini -> succeeds via OpenRouter
    ans1 = asyncio.run(chain.generate_main("sys", "What is Dijkstra?"))
    assert "via fallback" in ans1
    assert chain.provider_name == "openrouter"
    assert openrouter.main_calls == 1

    # Duplicate prompt hits result cache (0 extra provider calls)
    ans2 = asyncio.run(chain.generate_main("sys", "What is Dijkstra?"))
    assert ans2 == ans1
    assert openrouter.main_calls == 1

    # Trigger 2nd failure on Gemini to open circuit breaker
    asyncio.run(chain.generate_main("sys", "Another question?"))
    assert limiter.circuit.is_open("gemini") is True


def test_p4_retry_backoff_on_429() -> None:
    limiter = CentralLimiter()
    attempts = {"n": 0}

    async def flaky() -> str:
        attempts["n"] += 1
        if attempts["n"] < 2:
            raise RetryableProviderError("HTTP 429 rate limit")
        return "recovered"

    out = asyncio.run(limiter.run_with_backoff(provider="gemini", model="main", fn=flaky))
    assert out == "recovered"
    assert attempts["n"] == 2


def test_p4_end_to_end_failover_burst_429_tools_and_reembed(tmp_path: Path) -> None:
    db = FakeDB()
    store = LocalFileStore(tmp_path / "files")
    state = {"user": AuthenticatedUser(uid="user-p4", email="p4@uni.edu", name="Student")}
    embedder = SemanticTestEmbedder()
    limiter = CentralLimiter()
    chain = FailoverLLM([DisabledGeminiStub(), FallbackOpenRouterStub()], limiter=limiter)

    # Reset global limiter user bucket to a tight burst limit to verify clean 429 handling
    global_limiter = get_limiter()
    global_limiter._buckets["user:user-p4"] = TokenBucket(rate_per_sec=0.01, capacity=2.0)

    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_file_store] = lambda: store
    app.dependency_overrides[get_query_embedder] = lambda: embedder
    app.dependency_overrides[get_chat_llm] = lambda: chain

    try:
        client = TestClient(app)

        # 1. Tools catalog and health endpoint
        tools = client.get("/settings/tools")
        assert tools.status_code == 200
        assert "llm" in tools.json()["stages"]
        assert "embedder" in tools.json()["stages"]

        health_res = client.post("/settings/tools/test", json={"provider": "local_embed"})
        assert health_res.status_code == 200
        assert health_res.json()["healthy"] is True

        # 2. Create Desk, ingest source
        desk_id = client.post("/desks", json={"title": "Systems P4"}).json()["id"]
        old_key = client.get(f"/desks/{desk_id}").json()["embed_key"]
        up = client.post(
            f"/desks/{desk_id}/sources/file",
            files={"file": ("notes.md", b"# Ch 1\n\nDijkstra uses a binary heap.", "text/markdown")},
        )
        assert up.status_code == 202

        runner = MongoJobRunner(db)  # type: ignore[arg-type]
        job = asyncio.run(runner.claim_next("worker-p4"))
        assert job is not None
        asyncio.run(
            run_ingest_job(
                job=job,
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=AtlasVectorStore(db),  # type: ignore[arg-type]
                runner=runner,
                worker_id="worker-p4",
                embedder=embedder,
            )
        )

        # 3. Chat with Gemini disabled -> succeeds via OpenRouter fallback + burst returns clean 429
        r1 = client.post(f"/desks/{desk_id}/chat", json={"message": "Explain dijkstra", "stream": False})
        assert r1.status_code == 200
        assert r1.json()["assistant_message"]["provider_used"] == "openrouter"

        r2 = client.post(f"/desks/{desk_id}/chat", json={"message": "Explain heap", "stream": False})
        assert r2.status_code == 200

        # 3rd rapid request exceeds capacity=2 -> must return clean JSON 429 (not unhandled 500)
        r3 = client.post(f"/desks/{desk_id}/chat", json={"message": "Burst request", "stream": False})
        assert r3.status_code == 429
        assert "retry_after" in r3.json()

        # 4. Switch Desk to offline embeddings via POST /desks/{id}/reembed (F4)
        reembed_res = client.post(f"/desks/{desk_id}/reembed", json={"mode": "offline"})
        assert reembed_res.status_code == 202
        re_job = asyncio.run(runner.claim_next("worker-p4"))
        assert re_job is not None and re_job["kind"] == "reembed"
        moved = asyncio.run(
            run_reembed_job(
                job=re_job,
                db=db,  # type: ignore[arg-type]
                vector_store=AtlasVectorStore(db),  # type: ignore[arg-type]
                runner=runner,
                worker_id="worker-p4",
                embedder=embedder,
            )
        )
        assert moved >= 1
        updated_desk = client.get(f"/desks/{desk_id}").json()
        assert updated_desk["embed_key"].startswith("local:")
        assert db[chunk_collection_name(old_key)].docs == []
        assert len(db[chunk_collection_name(updated_desk["embed_key"])].docs) >= 1
    finally:
        global_limiter._buckets.pop("user:user-p4", None)
        app.dependency_overrides.clear()
