import asyncio
import math
import re
from typing import Any, Protocol

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.providers.registry import get_embedder_for_key
from app.stores.vector_store import VectorStore, chunk_collection_name


class QueryEmbedder(Protocol):
    """Protocol for embedding retrieval queries."""

    async def embed_query(self, text: str, model: str, dims: int) -> list[float]:
        """Embed a user query."""


class GeminiQueryEmbedder:
    """Google Gemini query embedder using RETRIEVAL_QUERY task type."""

    async def embed_query(self, text: str, model: str, dims: int) -> list[float]:
        settings = get_settings()
        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured.")

        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.gemini_api_key)

        def _call() -> list[float]:
            resp = client.models.embed_content(
                model=model,
                contents=[text],
                config=types.EmbedContentConfig(
                    task_type="RETRIEVAL_QUERY",
                    output_dimensionality=dims,
                ),
            )
            vals = list(resp.embeddings[0].values or []) if resp.embeddings else []
            if dims < 3072 and vals:
                norm = math.sqrt(sum(v * v for v in vals)) or 1.0
                vals = [v / norm for v in vals]
            return vals

        return await asyncio.to_thread(_call)


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]{2,}", text.lower()))


async def rewrite_standalone_query(
    question: str, history: list[dict[str, Any]], llm_client: Any = None
) -> str:
    """Rewrite a follow-up question into a standalone query using recent turns (section 8.1)."""
    recent = [m for m in history if not m.get("archived")][-4:]
    if not recent:
        return question.strip()

    settings = get_settings()
    if llm_client is None and not (settings.gemini_api_key and (settings.llm_light or settings.llm_main)):
        return question.strip()

    turns = "\n".join(f"{m['role']}: {m['content'][:300]}" for m in recent)
    prompt = (
        "Rewrite the final user question into a concise, standalone search query using the conversation context. "
        "Return only the rewritten query.\n\n"
        f"{turns}\nuser: {question}"
    )
    try:
        if llm_client is not None:
            out = await llm_client.generate_light(prompt)
            return out.strip() or question.strip()

        from google import genai

        client = genai.Client(api_key=settings.gemini_api_key)
        model = settings.llm_light or settings.llm_main
        resp = await asyncio.to_thread(
            lambda: client.models.generate_content(model=model, contents=prompt)
        )
        return (resp.text or "").strip() or question.strip()
    except Exception:
        return question.strip()


def reciprocal_rank_fusion(
    vector_docs: list[dict[str, Any]],
    keyword_docs: list[dict[str, Any]],
    k: int = 60,
) -> list[dict[str, Any]]:
    """Combine vector and keyword rankings using Reciprocal Rank Fusion (section 8.4)."""
    scores: dict[str, float] = {}
    by_id: dict[str, dict[str, Any]] = {}

    for rank, doc in enumerate(vector_docs, start=1):
        doc_id = str(doc.get("_id") or doc.get("chunk_hash"))
        by_id[doc_id] = doc
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)

    for rank, doc in enumerate(keyword_docs, start=1):
        doc_id = str(doc.get("_id") or doc.get("chunk_hash"))
        by_id.setdefault(doc_id, doc)
        scores[doc_id] = scores.get(doc_id, 0.0) + 1.0 / (k + rank)

    ordered = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    return [by_id[doc_id] for doc_id, _ in ordered]


def _lexical_overlap_rerank(query: str, docs: list[dict[str, Any]], top_k: int) -> list[dict[str, Any]]:
    """Fast local fallback reranker scoring query token overlap + original rank."""
    q_tokens = _tokenize(query)
    scored: list[tuple[float, dict[str, Any]]] = []
    for idx, doc in enumerate(docs):
        d_tokens = _tokenize(doc.get("text", "") + " " + doc.get("heading_path", ""))
        overlap = len(q_tokens & d_tokens) / max(len(q_tokens), 1)
        rrf_bonus = 1.0 / (idx + 10)
        scored.append((overlap + rrf_bonus, doc))
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [doc for _, doc in scored[:top_k]]


async def rerank_chunks(
    query: str, docs: list[dict[str, Any]], top_k: int = 8, llm_client: Any = None
) -> list[dict[str, Any]]:
    """Re-rank top-20 retrieved chunks down to best 6-8 chunks (section 8.5)."""
    if len(docs) <= top_k:
        return docs

    settings = get_settings()
    if llm_client is None and not (settings.gemini_api_key and (settings.llm_light or settings.llm_main)):
        return _lexical_overlap_rerank(query, docs, top_k)

    # Lightweight LLM rerank over numbered snippets when cloud light model is configured.
    try:
        items = "\n".join(
            f"[{i}] ({d.get('heading_path', '')} p.{d.get('page', 1)}): {d.get('text', '')[:280]}"
            for i, d in enumerate(docs[:20])
        )
        prompt = (
            f"Query: {query}\n"
            f"Pick the {top_k} most relevant passage indices in order of relevance. "
            "Reply ONLY with comma-separated integers, e.g. 2,0,5.\n\n" + items
        )
        if llm_client is not None:
            raw = await llm_client.generate_light(prompt)
        else:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            model = settings.llm_light or settings.llm_main
            resp = await asyncio.to_thread(
                lambda: client.models.generate_content(model=model, contents=prompt)
            )
            raw = resp.text or ""

        indices = [int(n) for n in re.findall(r"\d+", raw)]
        picked: list[dict[str, Any]] = []
        seen: set[int] = set()
        for idx in indices:
            if 0 <= idx < len(docs) and idx not in seen:
                seen.add(idx)
                picked.append(docs[idx])
            if len(picked) >= top_k:
                break
        if picked:
            return picked
    except Exception:
        pass
    return _lexical_overlap_rerank(query, docs, top_k)


async def retrieve_relevant_chunks(
    *,
    db: AsyncIOMotorDatabase,
    vector_store: VectorStore,
    user_id: str,
    desk_id: str,
    embed_key: str,
    query: str,
    chapter_id: str | None = None,
    topic_id: str | None = None,
    query_embedder: QueryEmbedder | None = None,
    llm_client: Any = None,
    top_k: int = 8,
    excluded_source_ids: list[str] | None = None,
) -> list[dict[str, Any]]:
    """
    Retrieve top-20 candidates filtered by user_id + desk_id (F3, F13),
    optionally fuse with keyword search via RRF, and rerank to best 6-8 chunks.
    """
    settings = get_settings()
    model, _, dims_str = embed_key.rpartition(":")
    dims = int(dims_str) if dims_str.isdigit() else 768
    embedder = query_embedder or get_embedder_for_key(embed_key)

    q_vec = await embedder.embed_query(query, model=model, dims=dims)
    vector_docs = await vector_store.search(
        embed_key=embed_key,
        user_id=user_id,
        desk_id=desk_id,
        query_vector=q_vec,
        limit=20,
        chapter_id=chapter_id,
        topic_id=topic_id,
        excluded_source_ids=excluded_source_ids,
    )

    candidates = vector_docs
    if settings.hybrid_search:
        col = db[chunk_collection_name(embed_key)]
        filt: dict[str, Any] = {"user_id": user_id, "desk_id": desk_id}
        if chapter_id:
            filt["chapter_id"] = chapter_id
        if topic_id:
            filt["topic_id"] = topic_id
        if excluded_source_ids:
            filt["source_id"] = {"$nin": excluded_source_ids}
        all_docs = await col.find(filt).to_list(length=None)
        q_tokens = _tokenize(query)
        q_low = query.strip().lower()
        scored_kw: list[tuple[float, int, dict[str, Any]]] = []
        for d in all_docs:
            txt = f"{d.get('heading_path', '')} {d.get('text', '')}"
            hits = len(q_tokens & _tokenize(txt))
            phrase_bonus = 2.0 if len(q_low) >= 4 and q_low in txt.lower() else 0.0
            if hits > 0 or phrase_bonus > 0:
                scored_kw.append((hits + phrase_bonus, hits, {**d, "_keyword_hits": hits}))
        scored_kw.sort(key=lambda pair: pair[0], reverse=True)
        kw_scored = [doc for _, _, doc in scored_kw[:20]]
        candidates = reciprocal_rank_fusion(vector_docs, kw_scored)[:20]

    ranked = await rerank_chunks(query, candidates, top_k=top_k, llm_client=llm_client)
    if ranked and query_embedder is None:
        top_vec_score = max(float(d.get("_retrieval_score", 0.0)) for d in ranked)
        top_kw_hits = max(int(d.get("_keyword_hits", 0)) for d in ranked)
        # Fallback lexical hit check even if hybrid_search is disabled
        if top_kw_hits == 0:
            q_tokens = _tokenize(query)
            top_kw_hits = max(
                (len(q_tokens & _tokenize(f"{d.get('heading_path', '')} {d.get('text', '')}")) for d in ranked),
                default=0,
            )
        if top_vec_score < settings.min_relevance_score and top_kw_hits == 0:
            return []
    return ranked
