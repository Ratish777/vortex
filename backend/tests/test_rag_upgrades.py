import asyncio
from pathlib import Path
from unittest.mock import patch

from bson import ObjectId

from app.config import Settings, get_settings
from app.services.chat import _is_broad_summary_query, prepare_chat_context, system_instruction_for_mode
from app.services.retrieval import retrieve_relevant_chunks
from app.stores.vector_store import AtlasVectorStore, chunk_collection_name
from tests.test_ingestion_p2 import FakeDB


class _StaticEmbedder:
    def __init__(self, vec: list[float]) -> None:
        self.vec = vec

    async def embed_query(self, text: str, model: str, dims: int) -> list[float]:
        return self.vec


class _CaptureLLM:
    provider_name = "capture-llm"

    async def generate_light(self, prompt: str) -> str:
        return prompt.splitlines()[-1].replace("user:", "").strip()

    async def generate_main(self, system: str, prompt: str) -> str:
        return "Grounded summary [1]."

    async def stream_main(self, system: str, prompt: str):
        yield "Grounded summary [1]."


def test_config_rag_defaults() -> None:
    # Clear lru_cache so Settings reads current code/env defaults cleanly
    get_settings.cache_clear()
    cfg = Settings(_env_file=None)
    assert cfg.hybrid_search is True
    assert cfg.min_relevance_score == 0.22


def test_uncapped_numpy_vector_fallback_beyond_2000_chunks() -> None:
    async def _run() -> None:
        db = FakeDB()
        store = AtlasVectorStore(db)  # type: ignore[arg-type]
        embed_key = "gemini-embedding-2:4"
        col = db[chunk_collection_name(embed_key)]

        docs = []
        for i in range(2500):
            # Only chunk #2495 points strongly along dimension 3
            vec = [0.0, 0.0, 0.0, 1.0] if i == 2495 else [1.0, 0.0, 0.0, 0.0]
            docs.append(
                {
                    "_id": ObjectId(),
                    "user_id": "u1",
                    "desk_id": "d1",
                    "source_id": "s1",
                    "chunk_hash": f"h-{i}",
                    "page": i + 1,
                    "text": f"Chunk text {i}",
                    "embedding": vec,
                }
            )
        await col.insert_many(docs)

        hits = await store.search(
            embed_key=embed_key,
            user_id="u1",
            desk_id="d1",
            query_vector=[0.0, 0.0, 0.0, 1.0],
            limit=3,
        )
        assert len(hits) == 3
        assert hits[0]["chunk_hash"] == "h-2495"
        assert hits[0]["_retrieval_score"] > 0.99

    asyncio.run(_run())


def test_hybrid_keyword_scan_uncapped_beyond_500_chunks() -> None:
    async def _run() -> None:
        db = FakeDB()
        store = AtlasVectorStore(db)  # type: ignore[arg-type]
        embed_key = "gemini-embedding-2:4"
        col = db[chunk_collection_name(embed_key)]

        docs = []
        for i in range(650):
            txt = "Exact equation EQ_99_DELTA relates entropy and flux." if i == 640 else f"Filler noise paragraph {i}"
            # Deliberately give vector [1, 0, 0, 0] to filler chunks and orthogonal to target so vector search alone misses #640
            vec = [0.0, 1.0, 0.0, 0.0] if i == 640 else [1.0, 0.0, 0.0, 0.0]
            docs.append(
                {
                    "_id": ObjectId(),
                    "user_id": "u1",
                    "desk_id": "d1",
                    "source_id": "s1",
                    "chunk_hash": f"kw-{i}",
                    "heading_path": f"Ch {i // 50 + 1}",
                    "page": i + 1,
                    "text": txt,
                    "embedding": vec,
                }
            )
        await col.insert_many(docs)

        hits = await retrieve_relevant_chunks(
            db=db,  # type: ignore[arg-type]
            vector_store=store,
            user_id="u1",
            desk_id="d1",
            embed_key=embed_key,
            query="EQ_99_DELTA",
            query_embedder=_StaticEmbedder([1.0, 0.0, 0.0, 0.0]),
            top_k=5,
        )
        assert any(h["chunk_hash"] == "kw-640" for h in hits)

    asyncio.run(_run())


def test_relevance_cutoff_returns_empty_for_irrelevant_query() -> None:
    async def _run() -> None:
        db = FakeDB()
        store = AtlasVectorStore(db)  # type: ignore[arg-type]
        embed_key = "gemini-embedding-2:4"
        col = db[chunk_collection_name(embed_key)]

        await col.insert_one(
            {
                "_id": ObjectId(),
                "user_id": "u1",
                "desk_id": "d1",
                "source_id": "s1",
                "chunk_hash": "bio-1",
                "heading_path": "Biology",
                "page": 1,
                "text": "Photosynthesis converts sunlight into chemical energy in chloroplasts.",
                "embedding": [1.0, 0.0, 0.0, 0.0],
            }
        )

        # Orthogonal vector -> score 0.0 < min_relevance_score (0.22) AND zero keyword hits
        with patch("app.services.retrieval.get_embedder_for_key", return_value=_StaticEmbedder([0.0, 1.0, 0.0, 0.0])):
            hits = await retrieve_relevant_chunks(
                db=db,  # type: ignore[arg-type]
                vector_store=store,
                user_id="u1",
                desk_id="d1",
                embed_key=embed_key,
                query="tax accounting depreciation",
                query_embedder=None,
                top_k=5,
            )
        assert hits == []

    asyncio.run(_run())


def test_broad_chapter_summary_and_system_prompt() -> None:
    assert _is_broad_summary_query("Summarize chapter 1") is True
    assert _is_broad_summary_query("What is Ohm's law?") is False
    assert "SYNTHESIS GUIDE" in system_instruction_for_mode("normal", broad=True)

    async def _run() -> None:
        db = FakeDB()
        store = AtlasVectorStore(db)  # type: ignore[arg-type]
        embed_key = "gemini-embedding-2:4"
        desk_id = ObjectId()
        src_id = ObjectId()

        await db.sources.insert_one({"_id": src_id, "desk_id": str(desk_id), "user_id": "u1", "name": "Thermodynamics.pdf"})
        col = db[chunk_collection_name(embed_key)]
        await col.insert_many(
            [
                {
                    "_id": ObjectId(),
                    "user_id": "u1",
                    "desk_id": str(desk_id),
                    "source_id": str(src_id),
                    "chapter_id": "ch-1",
                    "chunk_hash": f"ch1-p{p}",
                    "heading_path": "Chapter 1",
                    "page": p,
                    "text": f"Chapter 1 concept on page {p}.",
                    "embedding": [1.0, 0.0, 0.0, 0.0],
                }
                for p in range(1, 25)
            ]
        )

        _, prompt, citations, _ = await prepare_chat_context(
            db=db,  # type: ignore[arg-type]
            vector_store=store,
            user_id="u1",
            desk={"_id": desk_id, "embed_key": embed_key},
            question="Summarize Chapter 1",
            chapter_id="ch-1",
            mode="normal",
            query_embedder=_StaticEmbedder([1.0, 0.0, 0.0, 0.0]),
            llm_client=_CaptureLLM(),
        )
        assert len(citations) == 16
        assert citations[0].page == 1
        assert citations[-1].page >= 20
        assert "<source index=" in prompt

    asyncio.run(_run())


def test_offline_embedding_bypasses_limiter_and_reembed_deduplicates() -> None:
    from fastapi.testclient import TestClient
    from app.auth import AuthenticatedUser, get_current_user
    from app.db import get_db
    from app.main import app
    from app.services.ingestion.embedding import embed_chunks_with_cache
    from app.services.limiter import TokenBucket, get_limiter

    class _LocalMock:
        async def embed_documents(self, texts: list[str], model: str, dims: int) -> list[list[float]]:
            return [[0.1, 0.2, 0.3, 0.4] for _ in texts]

    async def _run_local() -> None:
        db = FakeDB()
        local_key = "local:BAAI/bge-small-en-v1.5:4"
        limiter = get_limiter()
        limiter._buckets[f"embed:{local_key}"] = TokenBucket(rate_per_sec=0.0001, capacity=0.0)
        try:
            with patch("app.services.ingestion.embedding.get_embedder_for_key", return_value=_LocalMock()):
                chunks = [{"chunk_hash": f"l-{i}", "embed_text": f"text {i}"} for i in range(5)]
                out, calls = await embed_chunks_with_cache(db=db, chunks=chunks, embed_key=local_key)  # type: ignore[arg-type]
                assert calls == 1
                assert all(len(c["embedding"]) == 4 for c in out)
        finally:
            limiter._buckets.pop(f"embed:{local_key}", None)

    asyncio.run(_run_local())

    db = FakeDB()
    state = {"user": AuthenticatedUser(uid="u-dedup", email="d@uni.edu", name="Student")}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    try:
        client = TestClient(app)
        desk_id = client.post("/desks", json={"title": "Dedup Desk"}).json()["id"]
        online_key = get_settings().embed_key
        asyncio.run(
            db[chunk_collection_name(online_key)].insert_one(
                {"_id": ObjectId(), "user_id": "u-dedup", "desk_id": desk_id, "chunk_hash": "c1", "text": "hi"}
            )
        )
        r1 = client.post(f"/desks/{desk_id}/reembed", json={"mode": "offline"})
        r2 = client.post(f"/desks/{desk_id}/reembed", json={"mode": "offline"})
        assert r1.status_code == 202 and r2.status_code == 202
        assert r1.json()["id"] == r2.json()["id"]
        expected_local_key = f"local:{get_settings().local_embed_model or 'BAAI/bge-small-en-v1.5'}:{get_settings().local_embed_dims}"
        assert db.jobs.docs[0]["params"]["new_embed_key"] == expected_local_key
    finally:
        app.dependency_overrides.clear()


def test_studio_delete_and_multi_collection_cascade_cleanup(tmp_path: Path) -> None:
    from fastapi.testclient import TestClient
    from app.auth import AuthenticatedUser, get_current_user
    from app.db import get_db
    from app.main import app
    from app.services.ingestion.pipeline import delete_desk_cascade, delete_source_cascade
    from app.stores.file_store import LocalFileStore, get_file_store

    db = FakeDB()
    store = LocalFileStore(tmp_path / "files")
    state = {"user": AuthenticatedUser(uid="u-del", email="del@uni.edu", name="Student")}
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_current_user] = lambda: state["user"]
    app.dependency_overrides[get_file_store] = lambda: store

    try:
        client = TestClient(app)
        desk_id = client.post("/desks", json={"title": "Cascade Desk"}).json()["id"]

        # Seed a Studio item with audio file and verify F3 isolation + DELETE /studio/{item_id}
        audio_key = "users/u-del/studio/test.wav"
        asyncio.run(store.save(audio_key, b"RIFFDATA", "audio/wav"))
        item_oid = ObjectId()
        asyncio.run(
            db.studio_items.insert_one(
                {
                    "_id": item_oid,
                    "desk_id": desk_id,
                    "user_id": "u-del",
                    "tool": "audio",
                    "scope": {"chapter_id": "", "topic_id": "", "label": "All Sources"},
                    "content": {"turns": []},
                    "attempts": [],
                    "audio_key": audio_key,
                    "source_set_hash": "abc",
                    "model": "gemini",
                    "stale": False,
                    "status": "ready",
                    "error": "",
                }
            )
        )
        state["user"] = AuthenticatedUser(uid="other-user", email="o@uni.edu", name="Other")
        assert client.delete(f"/studio/{item_oid}").status_code == 404

        state["user"] = AuthenticatedUser(uid="u-del", email="del@uni.edu", name="Student")
        assert client.delete(f"/studio/{item_oid}").status_code == 204
        assert db.studio_items.docs == []
        assert not (tmp_path / "files" / audio_key).exists()

        # Verify source deletion cleans chunks across multiple chunk collections + unused caches
        src1_id = ObjectId()
        src2_id = ObjectId()
        asyncio.run(db.sources.insert_one({"_id": src1_id, "user_id": "u-del", "desk_id": desk_id, "file_hash": "fh1", "storage_key": ""}))
        asyncio.run(db.sources.insert_one({"_id": src2_id, "user_id": "u-del", "desk_id": desk_id, "file_hash": "fh2", "storage_key": ""}))
        asyncio.run(db.parse_cache.insert_one({"_id": "fh1:v1", "doc": {}}))
        asyncio.run(db.parse_cache.insert_one({"_id": "fh2:v1", "doc": {}}))
        asyncio.run(db.embedding_cache.insert_one({"_id": "ch1:local::384", "embedding": [1.0]}))
        asyncio.run(db.embedding_cache.insert_one({"_id": "ch2:local::384", "embedding": [1.0]}))
        asyncio.run(db["chunks_local__384"].insert_one({"_id": ObjectId(), "user_id": "u-del", "desk_id": desk_id, "source_id": str(src1_id), "chunk_hash": "ch1"}))
        asyncio.run(db["chunks_gemini_embedding_2_768"].insert_one({"_id": ObjectId(), "user_id": "u-del", "desk_id": desk_id, "source_id": str(src1_id), "chunk_hash": "ch1"}))
        asyncio.run(db["chunks_gemini_embedding_2_768"].insert_one({"_id": ObjectId(), "user_id": "u-del", "desk_id": desk_id, "source_id": str(src2_id), "chunk_hash": "ch2"}))

        asyncio.run(
            delete_source_cascade(
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=AtlasVectorStore(db),  # type: ignore[arg-type]
                user_id="u-del",
                desk_id=desk_id,
                source_id=str(src1_id),
            )
        )
        assert db["chunks_local__384"].docs == []
        assert len(db["chunks_gemini_embedding_2_768"].docs) == 1
        assert [d["_id"] for d in db.embedding_cache.docs] == ["ch2:local::384"]
        assert [d["_id"] for d in db.parse_cache.docs] == ["fh2:v1"]

        # Verify Desk deletion cleans remaining source, chunks, and caches
        asyncio.run(
            delete_desk_cascade(
                db=db,  # type: ignore[arg-type]
                file_store=store,
                vector_store=AtlasVectorStore(db),  # type: ignore[arg-type]
                user_id="u-del",
                desk_id=desk_id,
            )
        )
        assert db["chunks_gemini_embedding_2_768"].docs == []
        assert db.embedding_cache.docs == []
        assert db.parse_cache.docs == []
    finally:
        app.dependency_overrides.clear()


def test_ollama_embedder_routing_and_query_formatting() -> None:
    from app.providers.ollama import OllamaProvider
    from app.providers.registry import get_embedder_for_key

    embedder = get_embedder_for_key("local:ollama:qwen3-embedding:0.6b:1024")
    assert isinstance(embedder, OllamaProvider)

    calls: list[dict[str, object]] = []

    class _FakeResp:
        def __init__(self, count: int) -> None:
            self._count = count

        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, object]:
            return {"embeddings": [[3.0, 4.0] + [0.0] * 1022 for _ in range(self._count)]}

    class _FakeClient:
        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url: str, json: dict[str, object]):
            calls.append({"url": url, "json": json})
            inp = json["input"]
            cnt = len(inp) if isinstance(inp, list) else 1
            return _FakeResp(cnt)

    async def _run() -> None:
        with patch("app.providers.ollama.httpx.AsyncClient", return_value=_FakeClient()):
            vecs = await embedder.embed_documents(["doc one", "doc two"], model="local:ollama:qwen3-embedding:0.6b", dims=1024)
            assert len(vecs) == 2
            assert len(vecs[0]) == 1024
            assert abs(vecs[0][0] - 0.6) < 1e-6 and abs(vecs[0][1] - 0.8) < 1e-6

            q_vec = await embedder.embed_query("What is entropy?", model="local:ollama:qwen3-embedding:0.6b", dims=1024)
            assert len(q_vec) == 1024
            assert calls[0]["json"] == {"model": "qwen3-embedding:0.6b", "input": ["doc one", "doc two"]}
            q_input = calls[1]["json"]["input"]  # type: ignore[index]
            assert isinstance(q_input, list) and "Instruct:" in q_input[0] and "What is entropy?" in q_input[0]

    asyncio.run(_run())



