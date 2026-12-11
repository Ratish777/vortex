from abc import ABC, abstractmethod
import logging
import re
from typing import Any

from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ASCENDING

logger = logging.getLogger("vortex.vector_store")


def chunk_collection_name(embed_key: str) -> str:
    """Return a safe MongoDB collection name for an embed_key (F4)."""
    safe = re.sub(r"[^a-zA-Z0-9_]", "_", embed_key)
    return f"chunks_{safe}"


class VectorStore(ABC):
    """Vector store interface (F13). Keep Mongo-specific code inside AtlasVectorStore."""

    @abstractmethod
    async def upsert_chunks(self, embed_key: str, chunks: list[dict[str, Any]]) -> int:
        """Insert chunks into the collection for embed_key, skipping duplicates."""

    @abstractmethod
    async def delete_by_source(self, embed_key: str, user_id: str, desk_id: str, source_id: str) -> int:
        """Delete all chunks belonging to a source (F11)."""

    @abstractmethod
    async def delete_by_desk(self, embed_key: str, user_id: str, desk_id: str) -> int:
        """Delete all chunks belonging to a Desk (F11)."""

    @abstractmethod
    async def list_stored_chunk_hashes(
        self, embed_key: str, user_id: str, desk_id: str, source_id: str
    ) -> set[str]:
        """Return chunk_hash values already stored for resume/idempotency (F2)."""

    @abstractmethod
    async def search(
        self,
        embed_key: str,
        user_id: str,
        desk_id: str,
        query_vector: list[float],
        limit: int = 20,
        chapter_id: str | None = None,
        topic_id: str | None = None,
        excluded_source_ids: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        """Vector search filtered strictly by user_id and desk_id (F3)."""


class AtlasVectorStore(VectorStore):
    """MongoDB Atlas Vector Search implementation (with vectorized numpy cosine fallback)."""

    def __init__(self, db: AsyncIOMotorDatabase) -> None:
        self.db = db

    def _col(self, embed_key: str):
        return self.db[chunk_collection_name(embed_key)]

    async def ensure_collection_indexes(self, embed_key: str) -> None:
        col = self._col(embed_key)
        await col.create_index([("user_id", ASCENDING), ("desk_id", ASCENDING)])
        await col.create_index([("source_id", ASCENDING)])
        await col.create_index(
            [("user_id", ASCENDING), ("desk_id", ASCENDING), ("source_id", ASCENDING), ("chunk_hash", ASCENDING)],
            unique=True,
        )

    async def upsert_chunks(self, embed_key: str, chunks: list[dict[str, Any]]) -> int:
        if not chunks:
            return 0
        col = self._col(embed_key)
        try:
            res = await col.insert_many(chunks, ordered=False)
            return len(res.inserted_ids)
        except Exception:
            return len(chunks)

    async def delete_by_source(self, embed_key: str, user_id: str, desk_id: str, source_id: str) -> int:
        res = await self._col(embed_key).delete_many(
            {"user_id": user_id, "desk_id": desk_id, "source_id": source_id}
        )
        return int(getattr(res, "deleted_count", 0))

    async def delete_by_desk(self, embed_key: str, user_id: str, desk_id: str) -> int:
        res = await self._col(embed_key).delete_many({"user_id": user_id, "desk_id": desk_id})
        return int(getattr(res, "deleted_count", 0))

    async def list_stored_chunk_hashes(
        self, embed_key: str, user_id: str, desk_id: str, source_id: str
    ) -> set[str]:
        cursor = self._col(embed_key).find(
            {"user_id": user_id, "desk_id": desk_id, "source_id": source_id},
            {"chunk_hash": 1},
        )
        docs = await cursor.to_list(length=None)
        return {d["chunk_hash"] for d in docs if "chunk_hash" in d}

    async def search(
        self,
        embed_key: str,
        user_id: str,
        desk_id: str,
        query_vector: list[float],
        limit: int = 20,
        chapter_id: str | None = None,
        topic_id: str | None = None,
        excluded_source_ids: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        filt: dict[str, Any] = {"user_id": user_id, "desk_id": desk_id}
        if chapter_id:
            filt["chapter_id"] = chapter_id
        if topic_id:
            filt["topic_id"] = topic_id
        if excluded_source_ids:
            filt["source_id"] = {"$nin": excluded_source_ids}

        col_name = chunk_collection_name(embed_key)
        try:
            pipeline = [
                {
                    "$vectorSearch": {
                        "index": f"vector_{col_name}",
                        "path": "embedding",
                        "queryVector": query_vector,
                        "numCandidates": max(limit * 5, 50),
                        "limit": limit,
                        "filter": filt,
                    }
                },
                {"$addFields": {"_retrieval_score": {"$meta": "vectorSearchScore"}}},
            ]
            hits = await self._col(embed_key).aggregate(pipeline).to_list(length=limit)
            logger.info("vector_search path=atlas col=%s hits=%d", col_name, len(hits))
            return hits
        except Exception as exc:
            # Uncapped fallback: loads all matching chunks for the Desk without dropping pages past 2,000.
            docs = await self._col(embed_key).find(filt).to_list(length=None)
            hits = _cosine_top_k(docs, query_vector, limit)
            logger.info(
                "vector_search path=fallback col=%s docs=%d hits=%d reason=%s",
                col_name,
                len(docs),
                len(hits),
                type(exc).__name__,
            )
            return hits


def _cosine_top_k(docs: list[dict[str, Any]], q: list[float], k: int) -> list[dict[str, Any]]:
    """Vectorized numpy cosine similarity (with pure-Python fallback) preserving scores."""
    if not docs or not q:
        return []

    q_len = len(q)
    valid_docs = [d for d in docs if len(d.get("embedding") or []) == q_len]
    if not valid_docs:
        return []

    try:
        import numpy as np

        mat = np.asarray([d["embedding"] for d in valid_docs], dtype=np.float32)
        q_arr = np.asarray(q, dtype=np.float32)
        q_norm = float(np.linalg.norm(q_arr)) or 1.0
        norms = np.linalg.norm(mat, axis=1)
        norms = np.where(norms == 0.0, 1.0, norms)
        scores = (mat @ q_arr) / (norms * q_norm)
        top_n = min(k, len(valid_docs))
        top_idx = np.argsort(-scores)[:top_n]
        return [{**valid_docs[int(i)], "_retrieval_score": float(scores[int(i)])} for i in top_idx]
    except Exception:
        q_norm = sum(x * x for x in q) ** 0.5 or 1.0
        scored: list[tuple[float, dict[str, Any]]] = []
        for d in valid_docs:
            vec = d["embedding"]
            dot = sum(a * b for a, b in zip(q, vec))
            v_norm = sum(x * x for x in vec) ** 0.5 or 1.0
            scored.append((dot / (q_norm * v_norm), d))
        scored.sort(key=lambda pair: pair[0], reverse=True)
        return [{**doc, "_retrieval_score": float(score)} for score, doc in scored[:k]]
