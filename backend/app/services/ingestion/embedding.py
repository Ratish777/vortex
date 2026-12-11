import asyncio
import math
from typing import Any, Protocol

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.providers.registry import get_embedder_for_key
from app.services.limiter import TokenBucket, get_limiter


class Embedder(Protocol):
    """Minimal embedder protocol for cloud, offline, or test implementations."""

    async def embed_documents(self, texts: list[str], model: str, dims: int) -> list[list[float]]:
        """Embed a batch of document texts."""


def _normalize(vec: list[float]) -> list[float]:
    norm = math.sqrt(sum(v * v for v in vec))
    if norm <= 0.0:
        return vec
    return [v / norm for v in vec]


class GeminiEmbedder:
    """Google Gemini batch embedder using google-genai SDK."""

    async def embed_documents(self, texts: list[str], model: str, dims: int) -> list[list[float]]:
        settings = get_settings()
        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured for cloud embeddings.")

        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.gemini_api_key)

        def _call() -> list[list[float]]:
            content_items = [
                types.Content(parts=[types.Part.from_text(text=t)]) for t in texts
            ]
            resp = client.models.embed_content(
                model=model,
                contents=content_items,
                config=types.EmbedContentConfig(
                    task_type="RETRIEVAL_DOCUMENT",
                    output_dimensionality=dims,
                ),
            )
            vectors: list[list[float]] = []
            for emb in resp.embeddings or []:
                vals = list(emb.values or [])
                vectors.append(_normalize(vals) if dims < 3072 else vals)
            return vectors

        return await asyncio.to_thread(_call)


async def embed_chunks_with_cache(
    *,
    db: AsyncIOMotorDatabase,
    chunks: list[dict[str, Any]],
    embed_key: str,
    embedder: Embedder | None = None,
    batch_size: int = 64,
    concurrency: int = 4,
    on_batch_done: Any = None,
) -> tuple[list[dict[str, Any]], int]:
    """
    Attach `embedding` to every chunk, reusing `embedding_cache` first.
    Returns (chunks_with_embeddings, api_calls_made).
    """
    if not chunks:
        return [], 0

    model, _, dims_str = embed_key.rpartition(":")
    dims = int(dims_str) if dims_str.isdigit() else 768
    active_embedder = embedder or get_embedder_for_key(embed_key)

    # 1. Check embedding_cache for all chunk hashes.
    missing: list[dict[str, Any]] = []
    for ch in chunks:
        cache_id = f"{ch['chunk_hash']}:{embed_key}"
        cached = await db.embedding_cache.find_one({"_id": cache_id})
        if cached and "embedding" in cached:
            ch["embedding"] = cached["embedding"]
        else:
            missing.append(ch)

    if not missing:
        return chunks, 0

    # 2. Embed missing chunks safely within RPM=30 / RPD=1500 limits (F5).
    is_offline = embed_key.startswith("local:") or embed_key.startswith("ollama:")
    is_ollama = embed_key.startswith("local:ollama:") or embed_key.startswith("ollama:")
    limiter = get_limiter()
    if not is_offline and embedder is None:
        effective_batch = min(batch_size, 20)
        effective_conc = 1
    elif is_ollama and embedder is None:
        # Keep Ollama batches moderate and sequential so laptop RAM/GPU stays responsive.
        effective_batch = min(batch_size, 24)
        effective_conc = 1
    else:
        effective_batch = batch_size
        effective_conc = concurrency
    bucket_key = f"embed:{embed_key}"
    if not is_offline and embedder is None:
        existing_bucket = limiter._buckets.get(bucket_key)
        # Keep paced below 30 RPM (0.40 req/s = 24 RPM) with capacity=1 so initial bursts never spike TPM/RPM.
        if existing_bucket is None or existing_bucket.rate > 0.45:
            limiter._buckets[bucket_key] = TokenBucket(rate_per_sec=0.40, capacity=1.0)

    sem = asyncio.Semaphore(effective_conc)
    api_calls = 0

    async def _run_batch(batch: list[dict[str, Any]]) -> None:
        nonlocal api_calls
        async with sem:
            texts = [c["embed_text"] for c in batch]
            if embedder is None and not is_offline:
                vectors = await limiter.run_with_backoff(
                    provider="embed",
                    model=embed_key,
                    fn=lambda: active_embedder.embed_documents(texts, model=model, dims=dims),
                    max_attempts=6,
                    max_wait_seconds=65.0,
                    wait_timeout=120.0,
                )
            else:
                vectors = await active_embedder.embed_documents(texts, model=model, dims=dims)
            if len(vectors) != len(batch):
                raise RuntimeError(
                    f"Embedder returned {len(vectors)} vector(s) for batch of {len(batch)} chunk(s)."
                )
            api_calls += 1
            for item, vec in zip(batch, vectors):
                item["embedding"] = vec
                cache_id = f"{item['chunk_hash']}:{embed_key}"
                try:
                    await db.embedding_cache.insert_one({"_id": cache_id, "embedding": vec})
                except Exception:
                    pass
            if on_batch_done:
                await on_batch_done(batch)

    batches = [missing[i : i + effective_batch] for i in range(0, len(missing), effective_batch)]
    if effective_conc <= 1:
        for b in batches:
            await _run_batch(b)
    else:
        await asyncio.gather(*(_run_batch(b) for b in batches))
    return chunks, api_calls
