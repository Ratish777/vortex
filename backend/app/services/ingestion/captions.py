import asyncio
from pathlib import Path
from typing import Any

from app.config import get_settings
from app.services.ingestion.chunking import compute_chunk_hash


async def enrich_image_pages(
    *,
    pages: list[dict[str, Any]],
    pdf_bytes: bytes | None,
    user_id: str,
    desk_id: str,
    source_id: str,
) -> list[dict[str, Any]]:
    """
    Render and caption image-heavy pages with little text after the source is searchable.
    Capped by MAX_CAPTION_PAGES (default 40). Skips cleanly if vision keys aren't set.
    """
    settings = get_settings()
    if not pdf_bytes or not settings.gemini_api_key or not settings.llm_light:
        return []

    candidates = [
        p
        for p in pages
        if p.get("has_images") and len((p.get("text") or "").strip()) < 120
    ][: settings.max_caption_pages]
    if not candidates:
        return []

    def _caption_pages() -> list[dict[str, Any]]:
        import fitz
        from google import genai
        from google.genai import types

        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        client = genai.Client(api_key=settings.gemini_api_key)
        caption_chunks: list[dict[str, Any]] = []
        try:
            for p in candidates:
                page_idx = int(p["page_num"]) - 1
                if page_idx < 0 or page_idx >= len(doc):
                    continue
                pix = doc[page_idx].get_pixmap(dpi=120)
                img_bytes = pix.tobytes("png")
                resp = client.models.generate_content(
                    model=settings.llm_light,
                    contents=[
                        types.Part.from_bytes(data=img_bytes, mime_type="image/png"),
                        "Describe the diagram, chart, or figure on this textbook page concisely for study search.",
                    ],
                )
                cap = (resp.text or "").strip()
                if cap:
                    c_hash = compute_chunk_hash("caption", f"p{p['page_num']}:{cap}")
                    caption_chunks.append(
                        {
                            "user_id": user_id,
                            "desk_id": desk_id,
                            "source_id": source_id,
                            "chunk_hash": c_hash,
                            "page": p["page_num"],
                            "chapter_id": "",
                            "topic_id": "",
                            "heading_path": f"Page {p['page_num']} Figure",
                            "kind": "caption",
                            "text": cap,
                            "embed_text": f"Page {p['page_num']} Figure\n\n{cap}",
                        }
                    )
        finally:
            doc.close()
        return caption_chunks

    return await asyncio.to_thread(_caption_pages)
