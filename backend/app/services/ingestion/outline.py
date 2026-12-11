import json
import uuid
from typing import Any

from app.config import get_settings


def _outline_from_toc(toc: list[dict[str, Any]], total_pages: int, source_id: str) -> list[dict[str, Any]]:
    """Convert PDF TOC entries into chapter > topic outline nodes."""
    chapters: list[dict[str, Any]] = []
    for item in toc:
        level = int(item.get("level", 1))
        title = str(item.get("title", "")).strip() or "Section"
        page = max(1, int(item.get("page", 1)))
        if level == 1 or not chapters:
            chapters.append(
                {
                    "id": str(uuid.uuid4()),
                    "title": title,
                    "page_start": page,
                    "page_end": total_pages,
                    "source_id": source_id,
                    "topics": [],
                }
            )
        else:
            chapters[-1]["topics"].append(
                {
                    "id": str(uuid.uuid4()),
                    "title": title,
                    "page_start": page,
                    "page_end": total_pages,
                }
            )

    for i, ch in enumerate(chapters):
        next_start = chapters[i + 1]["page_start"] if i + 1 < len(chapters) else total_pages
        ch["page_end"] = max(ch["page_start"], next_start - (1 if i + 1 < len(chapters) else 0))
        for j, tp in enumerate(ch["topics"]):
            tp_next = ch["topics"][j + 1]["page_start"] if j + 1 < len(ch["topics"]) else ch["page_end"]
            tp["page_end"] = max(tp["page_start"], tp_next - (1 if j + 1 < len(ch["topics"]) else 0))

    return chapters


def _outline_from_headings(
    pages: list[dict[str, Any]], total_pages: int, source_id: str
) -> list[dict[str, Any]]:
    """Build outline from detected large/bold headings across pages (F12)."""
    candidates: list[dict[str, Any]] = []
    for p in pages:
        for h in p.get("headings", []):
            txt = str(h.get("text", "")).strip()
            if 3 <= len(txt) <= 100:
                candidates.append({"title": txt, "size": float(h.get("size", 12.0)), "page": p["page_num"]})

    if not candidates:
        return []

    max_size = max(c["size"] for c in candidates)
    chapter_threshold = max_size - 1.5
    chapters: list[dict[str, Any]] = []
    for c in candidates[:60]:
        if c["size"] >= chapter_threshold or not chapters:
            chapters.append(
                {
                    "id": str(uuid.uuid4()),
                    "title": c["title"],
                    "page_start": c["page"],
                    "page_end": total_pages,
                    "source_id": source_id,
                    "topics": [],
                }
            )
        else:
            chapters[-1]["topics"].append(
                {
                    "id": str(uuid.uuid4()),
                    "title": c["title"],
                    "page_start": c["page"],
                    "page_end": total_pages,
                }
            )

    for i, ch in enumerate(chapters):
        next_start = chapters[i + 1]["page_start"] if i + 1 < len(chapters) else total_pages
        ch["page_end"] = max(ch["page_start"], next_start - (1 if i + 1 < len(chapters) else 0))
    return chapters


def _outline_from_llm(
    pages: list[dict[str, Any]], total_pages: int, source_id: str, source_name: str
) -> list[dict[str, Any]]:
    """Single lightweight LLM call over heading candidates when TOC/font rules fail (F12)."""
    settings = get_settings()
    if not settings.gemini_api_key or not settings.llm_light:
        return []

    snippets = [
        f"p.{p['page_num']}: {(p.get('text') or '')[:200]}"
        for p in pages[:30]
        if (p.get("text") or "").strip()
    ]
    if not snippets:
        return []

    try:
        from google import genai

        client = genai.Client(api_key=settings.gemini_api_key)
        prompt = (
            "Group these page snippets into a concise JSON array of chapters "
            "[{\"title\": str, \"page_start\": int, \"page_end\": int}]. "
            "Return JSON only.\n\n" + "\n".join(snippets)
        )
        resp = client.models.generate_content(model=settings.llm_light, contents=prompt)
        raw = (resp.text or "").strip().strip("`")
        if raw.startswith("json"):
            raw = raw[4:].strip()
        parsed = json.loads(raw)
        chapters = []
        for item in parsed:
            chapters.append(
                {
                    "id": str(uuid.uuid4()),
                    "title": str(item.get("title", source_name))[:100],
                    "page_start": max(1, int(item.get("page_start", 1))),
                    "page_end": min(total_pages, max(1, int(item.get("page_end", total_pages)))),
                    "source_id": source_id,
                    "topics": [],
                }
            )
        return chapters
    except Exception:
        return []


def build_source_outline(
    *, parsed_doc: dict[str, Any], source_id: str, source_name: str
) -> list[dict[str, Any]]:
    """
    Build chapter > topic tree using F12 priority order:
    1. PDF table of contents
    2. Font-size / markdown heading detection
    3. One LLM call over headings
    4. Single-chapter fallback
    """
    pages = parsed_doc.get("pages", [])
    toc = parsed_doc.get("toc", [])
    total_pages = max((p.get("page_num", 1) for p in pages), default=1)

    if toc:
        tree = _outline_from_toc(toc, total_pages, source_id)
        if tree:
            return tree

    tree = _outline_from_headings(pages, total_pages, source_id)
    if tree:
        return tree

    tree = _outline_from_llm(pages, total_pages, source_id, source_name)
    if tree:
        return tree

    return [
        {
            "id": str(uuid.uuid4()),
            "title": source_name,
            "page_start": 1,
            "page_end": total_pages,
            "source_id": source_id,
            "topics": [],
        }
    ]
