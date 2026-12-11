import asyncio
import hashlib
import math
from typing import Any

from app.config import get_settings
from app.providers.base import Embedder, ProviderHealth, Reranker


class LocalSentenceEmbedder(Embedder):
    """Offline sentence-transformers embedder (with lightweight deterministic fallback if uninstalled)."""

    mode = "offline"

    def __init__(self) -> None:
        settings = get_settings()
        self.model_name = settings.local_embed_model or "BAAI/bge-small-en-v1.5"
        self.dims = settings.local_embed_dims or 384

    def _encode_batch(self, texts: list[str], dims: int) -> list[list[float]]:
        try:
            from sentence_transformers import SentenceTransformer

            model = SentenceTransformer(self.model_name)
            vecs = model.encode(texts, batch_size=32, normalize_embeddings=True)
            return [v.tolist() for v in vecs]
        except ImportError:
            # Deterministic hash-projection fallback when sentence-transformers isn't installed.
            out: list[list[float]] = []
            for t in texts:
                vec = [0.0] * dims
                for tok in t.lower().split():
                    idx = int(hashlib.md5(tok.encode("utf-8")).hexdigest(), 16) % dims
                    vec[idx] += 1.0
                norm = math.sqrt(sum(x * x for x in vec)) or 1.0
                out.append([x / norm for x in vec])
            return out

    async def embed_documents(self, texts: list[str], model: str, dims: int) -> list[list[float]]:
        return await asyncio.to_thread(self._encode_batch, texts, dims)

    async def embed_query(self, text: str, model: str, dims: int) -> list[float]:
        vecs = await asyncio.to_thread(self._encode_batch, [text], dims)
        return vecs[0]

    async def health_check(self) -> ProviderHealth:
        try:
            import sentence_transformers  # noqa: F401

            return ProviderHealth(
                id="local_embed",
                label="Local Embeddings (sentence-transformers)",
                stage="embedder",
                mode="offline",
                healthy=True,
                detail=f"Installed ({self.model_name})",
            )
        except ImportError:
            return ProviderHealth(
                id="local_embed",
                label="Local Embeddings (hash fallback)",
                stage="embedder",
                mode="offline",
                healthy=True,
                detail="Using lightweight offline projection (install sentence-transformers for neural vectors)",
            )


class LocalLexicalReranker(Reranker):
    """Offline reranker using token overlap."""

    async def rerank(self, query: str, docs: list[dict[str, Any]], top_k: int = 8) -> list[dict[str, Any]]:
        q_tokens = set(query.lower().split())
        scored = sorted(
            docs,
            key=lambda d: len(q_tokens & set(str(d.get("text", "")).lower().split())),
            reverse=True,
        )
        return scored[:top_k]
