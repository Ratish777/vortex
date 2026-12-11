import asyncio
import hashlib
import json
import re
from typing import Any

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.models.studio import (
    AudioScriptPayload,
    FlashCardsPayload,
    FormulaSheetPayload,
    InfographicPayload,
    MindMapNode,
    QuizPayload,
    ReportPayload,
    clamp_mindmap_depth,
)
from app.providers.base import LLM
from app.services.limiter import get_limiter
from app.stores.vector_store import chunk_collection_name

P5_TOOLS = {"flashcards", "quiz", "report"}
ALL_STUDIO_TOOLS = {"flashcards", "mindmap", "infographic", "formulas", "quiz", "audio", "report"}


async def compute_source_set_hash(db: AsyncIOMotorDatabase, user_id: str, desk_id: str) -> str:
    """Compute a deterministic hash of the Desk's active sources for stale tracking (F11)."""
    sources = await db.sources.find({"desk_id": desk_id, "user_id": user_id}).to_list(length=500)
    parts = sorted(
        f"{s['_id']}:{s.get('file_hash', '')}:{s.get('version', 1)}"
        for s in sources
    )
    return hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()


async def load_scope_chunks(
    *,
    db: AsyncIOMotorDatabase,
    user_id: str,
    desk_id: str,
    embed_key: str,
    chapter_id: str = "",
    topic_id: str = "",
    limit: int = 30,
) -> list[dict[str, Any]]:
    """Fetch chunks matching the requested Desk/chapter/topic scope (F3)."""
    col = db[chunk_collection_name(embed_key)]
    filt: dict[str, Any] = {"user_id": user_id, "desk_id": desk_id}
    if chapter_id:
        filt["chapter_id"] = chapter_id
    if topic_id:
        filt["topic_id"] = topic_id

    docs = await col.find(filt).to_list(length=limit)
    if not docs and (chapter_id or topic_id):
        docs = await col.find({"user_id": user_id, "desk_id": desk_id}).to_list(length=limit)
    docs.sort(key=lambda d: int(d.get("page", 1)))
    return docs


def _extract_json_block(raw: str) -> Any:
    cleaned = raw.strip()
    m = re.search(r"```(?:json)?\s*([\s\S]+?)\s*```", cleaned)
    if m:
        cleaned = m.group(1).strip()
    return json.loads(cleaned)


async def _call_studio_llm(prompt: str, llm_client: LLM | None = None) -> tuple[str, str]:
    """Call Gemini (or injected test LLM) at low temperature (0.3) per section 9."""
    settings = get_settings()
    if llm_client is not None:
        out = await llm_client.generate_main(
            "You are a precise academic study generator. Return valid JSON when requested.",
            prompt,
        )
        return out, llm_client.provider_name

    if not settings.gemini_api_key or not (settings.llm_main or settings.llm_light):
        return "", "extractive"

    from google import genai
    from google.genai import types

    model = settings.llm_main or settings.llm_light
    client = genai.Client(api_key=settings.gemini_api_key)
    config = types.GenerateContentConfig(temperature=0.3, tools=None)

    def _run() -> str:
        resp = client.models.generate_content(model=model, contents=prompt, config=config)
        return (resp.text or "").strip()

    try:
        text = await asyncio.to_thread(_run)
        return text, model
    except Exception:
        return "", "extractive"


def _fallback_flashcards(chunks: list[dict[str, Any]], scope_label: str, count: int) -> dict[str, Any]:
    cards = []
    for idx, ch in enumerate(chunks[:count], start=1):
        snippet = re.sub(r"\s+", " ", str(ch.get("text", ""))).strip()
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", snippet) if len(s.strip()) > 20]
        first = sentences[0] if sentences else snippet[:180]
        heading = ch.get("heading_path") or scope_label
        cards.append(
            {
                "front": f"Key concept #{idx} in {heading}",
                "back": first[:280],
                "source_page": int(ch.get("page", 1)),
                "repetitions": 0,
                "interval": 1,
                "ease": 2.5,
            }
        )
    if not cards:
        cards.append(
            {
                "front": f"Overview of {scope_label}",
                "back": "No indexed source text found for this scope yet.",
                "source_page": 1,
                "repetitions": 0,
                "interval": 1,
                "ease": 2.5,
            }
        )
    return FlashCardsPayload(cards=cards).model_dump()


def _fallback_quiz(chunks: list[dict[str, Any]], scope_label: str, count: int) -> dict[str, Any]:
    questions = []
    for idx, ch in enumerate(chunks[:count], start=1):
        snippet = re.sub(r"\s+", " ", str(ch.get("text", ""))).strip()
        fact = snippet[:140] or f"Concept {idx} from {scope_label}"
        heading = ch.get("heading_path") or scope_label
        questions.append(
            {
                "question": f"According to {heading} (p.{ch.get('page', 1)}), which statement matches your source?",
                "options": [
                    fact,
                    "None of the concepts in this chapter apply here.",
                    "The source states the exact opposite without evidence.",
                    "This topic is excluded from the uploaded material.",
                ],
                "answer_index": 0,
                "explanation": f"Directly stated on page {ch.get('page', 1)} under {heading}.",
                "source_page": int(ch.get("page", 1)),
                "difficulty": "medium",
                "topic": heading,
            }
        )
    if not questions:
        questions.append(
            {
                "question": f"Which scope is selected for {scope_label}?",
                "options": [scope_label, "Unrelated topic A", "Unrelated topic B", "Unrelated topic C"],
                "answer_index": 0,
                "explanation": "Matches the selected study scope.",
                "source_page": 1,
                "difficulty": "easy",
                "topic": scope_label,
            }
        )
    return QuizPayload(questions=questions).model_dump()


def _fallback_report(chunks: list[dict[str, Any]], scope_label: str) -> dict[str, Any]:
    bullets = []
    for ch in chunks[:8]:
        snippet = re.sub(r"\s+", " ", str(ch.get("text", ""))).strip()[:200]
        bullets.append(f"- **p.{ch.get('page', 1)} ({ch.get('heading_path', scope_label)}):** {snippet}")
    body = "\n".join(bullets) or "- No source passages available for this scope."
    md = (
        f"# Study Report: {scope_label}\n\n"
        f"## Introduction\nGrounded summary generated from your selected Desk sources for **{scope_label}**.\n\n"
        f"## Key concepts\n{body}\n\n"
        f"## Summary\nReview the cited pages above to reinforce core definitions and mechanisms.\n\n"
        f"## Glossary\n- **{scope_label}**: Primary scope covered in this report.\n\n"
        f"## Review questions\n1. What are the core ideas introduced in {scope_label}?\n"
        f"2. How do the examples on the cited pages support the main concept?"
    )
    return ReportPayload(markdown=md).model_dump()


def _fallback_mindmap(chunks: list[dict[str, Any]], scope_label: str) -> dict[str, Any]:
    children: list[MindMapNode] = []
    for idx, ch in enumerate(chunks[:6], start=1):
        heading = (ch.get("heading_path") or f"Section {idx}").split(">")[-1].strip()
        snippet = re.sub(r"\s+", " ", str(ch.get("text", ""))).strip()[:70]
        children.append(
            MindMapNode(
                label=heading[:45],
                children=[MindMapNode(label=snippet or f"Page {ch.get('page', 1)}")],
            )
        )
    root = clamp_mindmap_depth(MindMapNode(label=scope_label[:50], children=children))
    return root.model_dump()


def _fallback_infographic(chunks: list[dict[str, Any]], scope_label: str) -> dict[str, Any]:
    pages = sorted({int(c.get("page", 1)) for c in chunks}) or [1]
    steps = [
        {
            "title": (c.get("heading_path") or f"Step {i}").split(">")[-1].strip()[:50],
            "text": re.sub(r"\s+", " ", str(c.get("text", ""))).strip()[:150],
        }
        for i, c in enumerate(chunks[:4], start=1)
    ]
    return InfographicPayload(
        title=f"Visual Study Brief: {scope_label}",
        key_stats=[
            {"label": "Passages analyzed", "value": str(len(chunks))},
            {"label": "Pages covered", "value": f"p.{pages[0]}–p.{pages[-1]}"},
        ],
        steps=steps,
        comparisons=[{"item": scope_label, "points": ["Grounded in Desk sources", "Review cited pages"]}],
        takeaways=[s["text"][:100] for s in steps[:3] if s["text"]] or [f"Core review of {scope_label}"],
    ).model_dump()


def _fallback_formulas(chunks: list[dict[str, Any]], scope_label: str) -> dict[str, Any]:
    formula_chunks = [c for c in chunks if c.get("kind") == "formula"]
    entries = []
    for i, fc in enumerate(formula_chunks[:8], start=1):
        raw_latex = str(fc.get("text", "")).strip().strip("$").strip()
        entries.append(
            {
                "name": f"Formula {i} (p.{fc.get('page', 1)})",
                "latex": raw_latex or "f(x) = x",
                "variables": [{"symbol": "x", "meaning": "Input variable"}],
                "when_to_use": fc.get("heading_path", scope_label),
                "example": f"See page {fc.get('page', 1)}",
            }
        )
    if not entries:
        entries.append(
            {
                "name": f"{scope_label} Summary Expression",
                "latex": r"T(n) = O(n \log n)",
                "variables": [{"symbol": "n", "meaning": "Input size"}],
                "when_to_use": f"Reference template for {scope_label}",
                "example": "Review chapter equations in source text.",
            }
        )
    return FormulaSheetPayload(groups=[{"topic": scope_label, "formulas": entries}]).model_dump()


def _fallback_audio_script(chunks: list[dict[str, Any]], scope_label: str) -> dict[str, Any]:
    turns = [
        {"speaker": "A", "text": f"Welcome to your Vortex audio overview for {scope_label}."},
        {"speaker": "B", "text": "Let's walk through the main ideas directly from your uploaded sources."},
    ]
    for i, ch in enumerate(chunks[:4]):
        snippet = re.sub(r"\s+", " ", str(ch.get("text", ""))).strip()[:160]
        if snippet:
            turns.append(
                {
                    "speaker": "A" if i % 2 == 0 else "B",
                    "text": f"On page {ch.get('page', 1)}: {snippet}",
                }
            )
    turns.append({"speaker": "A", "text": "That wraps up this chapter overview. Try a quick quiz next!"})
    return AudioScriptPayload(turns=turns).model_dump()


async def generate_studio_content(
    *,
    db: AsyncIOMotorDatabase,
    tool: str,
    chunks: list[dict[str, Any]],
    scope_label: str,
    count: int = 10,
    llm_client: LLM | None = None,
) -> tuple[dict[str, Any], str]:
    """
    Generate Pydantic-validated Studio content (section 9) with caching by
    (tool, chunk_hashes, count, model) and Studio concurrency cap (F5).
    """
    settings = get_settings()
    model_id = (llm_client.provider_name if llm_client else None) or settings.llm_main or "extractive"
    chunk_sig = hashlib.sha256(
        "|".join(str(c.get("chunk_hash", "")) for c in chunks).encode("utf-8")
    ).hexdigest()
    cache_id = hashlib.sha256(f"{tool}:{chunk_sig}:{count}:{model_id}".encode("utf-8")).hexdigest()

    cached = await db.studio_cache.find_one({"_id": cache_id})
    if cached and isinstance(cached.get("content"), dict):
        return cached["content"], str(cached.get("model", model_id))

    context = "\n\n".join(
        f"[p.{c.get('page', 1)} | {c.get('heading_path', '')}] {str(c.get('text', ''))[:900]}"
        for c in chunks[:15]
    )

    limiter = get_limiter()
    async with limiter.studio_sem:
        content: dict[str, Any] | None = None
        used_model = model_id

        if context.strip():
            prompts = {
                "flashcards": (
                    f"Create {min(max(count, 10), 30)} study flash cards for '{scope_label}' from these sources. "
                    'Return JSON ONLY: {"cards":[{"front":str,"back":str,"source_page":int}]}.\n\n' + context
                ),
                "quiz": (
                    f"Create {min(max(count, 5), 15)} multiple-choice questions for '{scope_label}' from these sources. "
                    'Return JSON ONLY: {"questions":[{"question":str,"options":[str,str,str,str],'
                    '"answer_index":0,"explanation":str,"source_page":int,"difficulty":"medium","topic":str}]}.\n\n'
                    + context
                ),
                "report": (
                    f"Write a structured Markdown study report for '{scope_label}' with sections: "
                    "Introduction, Key concepts, Summary, Glossary, Review questions.\n\n" + context
                ),
                "mindmap": (
                    f"Build a mind map tree (depth <= 4) for '{scope_label}'. "
                    'Return JSON ONLY: {"label":str,"children":[{"label":str,"children":[...]}]}.\n\n' + context
                ),
                "infographic": (
                    f"Build a structured study infographic for '{scope_label}'. "
                    'Return JSON ONLY: {"title":str,"key_stats":[{"label":str,"value":str}],'
                    '"steps":[{"title":str,"text":str}],"comparisons":[{"item":str,"points":[str]}],'
                    '"takeaways":[str]}.\n\n' + context
                ),
                "formulas": (
                    f"Extract all mathematical/technical formulas for '{scope_label}'. "
                    'Return JSON ONLY: {"groups":[{"topic":str,"formulas":[{"name":str,"latex":str,'
                    '"variables":[{"symbol":str,"meaning":str}],"when_to_use":str,"example":str}]}]}.\n\n'
                    + context
                ),
                "audio": (
                    f"Write a natural two-host study podcast script (speakers 'A' and 'B') for '{scope_label}'. "
                    'Return JSON ONLY: {"turns":[{"speaker":"A","text":str}]}.\n\n' + context
                ),
            }
            prompt = prompts.get(tool)
            if prompt:
                raw, used_model = await _call_studio_llm(prompt, llm_client=llm_client)
                if raw:
                    try:
                        if tool == "report":
                            content = ReportPayload(markdown=raw).model_dump()
                        else:
                            parsed = _extract_json_block(raw)
                            if tool == "flashcards":
                                content = FlashCardsPayload(**parsed).model_dump()
                            elif tool == "quiz":
                                content = QuizPayload(**parsed).model_dump()
                            elif tool == "mindmap":
                                content = clamp_mindmap_depth(MindMapNode(**parsed)).model_dump()
                            elif tool == "infographic":
                                content = InfographicPayload(**parsed).model_dump()
                            elif tool == "formulas":
                                content = FormulaSheetPayload(**parsed).model_dump()
                            elif tool == "audio":
                                content = AudioScriptPayload(**parsed).model_dump()
                    except Exception:
                        content = None

        if content is None:
            used_model = "extractive"
            if tool == "flashcards":
                content = _fallback_flashcards(chunks, scope_label, count)
            elif tool == "quiz":
                content = _fallback_quiz(chunks, scope_label, count)
            elif tool == "mindmap":
                content = _fallback_mindmap(chunks, scope_label)
            elif tool == "infographic":
                content = _fallback_infographic(chunks, scope_label)
            elif tool == "formulas":
                content = _fallback_formulas(chunks, scope_label)
            elif tool == "audio":
                content = _fallback_audio_script(chunks, scope_label)
            else:
                content = _fallback_report(chunks, scope_label)

    try:
        await db.studio_cache.insert_one({"_id": cache_id, "content": content, "model": used_model})
    except Exception:
        pass

    return content, used_model
