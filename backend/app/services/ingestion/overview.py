import asyncio
from datetime import datetime, timezone
from typing import Any

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings


def _extractive_overview(source_name: str, outline_tree: list[dict[str, Any]], pages: list[dict[str, Any]]) -> str:
    """Clean offline fallback overview when no LLM key is configured."""
    topics = [ch["title"] for ch in outline_tree[:8]]
    topic_lines = "\n".join(f"- {t}" for t in topics) if topics else f"- {source_name}"
    snippet = next(((p.get("text") or "").strip()[:300] for p in pages if (p.get("text") or "").strip()), "")
    return (
        f"### Overview of {source_name}\n\n"
        f"{snippet}\n\n"
        f"**Main topics:**\n{topic_lines}\n\n"
        f"**Suggested questions:**\n"
        f"- Summarize the key concepts in {topics[0] if topics else source_name}.\n"
        f"- What formulas or definitions appear in this source?"
    )


async def generate_overview_message(
    *,
    db: AsyncIOMotorDatabase,
    user_id: str,
    desk_id: str,
    source_name: str,
    outline_tree: list[dict[str, Any]],
    pages: list[dict[str, Any]],
) -> None:
    """
    Create the initial auto-overview assistant message (map-reduce over chapters
    when LLM keys are set), or a short update message for subsequent sources.
    """
    existing_count = await db.messages.count_documents({"desk_id": desk_id, "user_id": user_id})
    if existing_count > 0:
        await db.messages.insert_one(
            {
                "desk_id": desk_id,
                "user_id": user_id,
                "role": "assistant",
                "content": f"Added **{source_name}** ({len(pages)} pages) to your Desk sources.",
                "citations": [],
                "provider_used": "system",
                "archived": False,
                "created_at": datetime.now(timezone.utc),
            }
        )
        return

    settings = get_settings()
    content = ""
    provider = "extractive"

    if settings.gemini_api_key and (settings.llm_main or settings.llm_light):
        try:
            from google import genai

            client = genai.Client(api_key=settings.gemini_api_key)
            light_model = settings.llm_light or settings.llm_main
            main_model = settings.llm_main or settings.llm_light

            def _map_reduce() -> str:
                chapter_summaries: list[str] = []
                for ch in outline_tree[:8]:
                    sample = " ".join(
                        (p.get("text") or "")[:400]
                        for p in pages
                        if ch["page_start"] <= p.get("page_num", 1) <= ch["page_end"]
                    )[:2000]
                    if not sample:
                        continue
                    r = client.models.generate_content(
                        model=light_model,
                        contents=f"Summarize chapter '{ch['title']}' in 2-3 bullet points:\n{sample}",
                    )
                    if r.text:
                        chapter_summaries.append(f"**{ch['title']}**: {r.text.strip()}")

                joined = "\n\n".join(chapter_summaries) or (pages[0].get("text", "")[:2500] if pages else "")
                final = client.models.generate_content(
                    model=main_model,
                    contents=(
                        f"Write a helpful student overview for '{source_name}' with: "
                        "1) Short summary, 2) Main topics, 3) 3 suggested study questions.\n\n"
                        + joined
                    ),
                )
                return (final.text or "").strip()

            content = await asyncio.to_thread(_map_reduce)
            if content:
                provider = main_model
        except Exception:
            content = ""

    if not content:
        content = _extractive_overview(source_name, outline_tree, pages)

    await db.messages.insert_one(
        {
            "desk_id": desk_id,
            "user_id": user_id,
            "role": "assistant",
            "content": content,
            "citations": [],
            "provider_used": provider,
            "archived": False,
            "created_at": datetime.now(timezone.utc),
        }
    )
