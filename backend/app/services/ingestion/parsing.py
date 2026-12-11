from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict, dataclass, field
import os
from pathlib import Path
import re
from typing import Any
from urllib.parse import parse_qs, urlparse

from app.config import get_settings
from app.services.safety import MIME_BY_EXT, fetch_url_safely, validate_safe_url


@dataclass
class ParsedPage:
    """Normalized representation of a parsed page or slide."""

    page_num: int
    text: str
    tables: list[str] = field(default_factory=list)
    formulas: list[str] = field(default_factory=list)
    headings: list[dict[str, Any]] = field(default_factory=list)
    has_images: bool = False

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _extract_formulas(text: str) -> tuple[str, list[str]]:
    """Extract display/block equations so chunking keeps formulas intact."""
    formulas: list[str] = []

    def _keep(match: re.Match[str]) -> str:
        formulas.append(match.group(0).strip())
        return ""

    cleaned = re.sub(r"\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]", _keep, text)
    return cleaned.strip(), formulas


def _table_to_markdown(rows: list[list[Any]]) -> str:
    """Convert extracted PDF/DOCX table rows into GitHub-flavored Markdown."""
    if not rows:
        return ""
    norm = [[str(c or "").replace("\n", " ").strip() for c in r] for r in rows]
    width = max(len(r) for r in norm)
    norm = [r + [""] * (width - len(r)) for r in norm]
    header = "| " + " | ".join(norm[0]) + " |"
    sep = "| " + " | ".join(["---"] * width) + " |"
    body = ["| " + " | ".join(r) + " |" for r in norm[1:]]
    return "\n".join([header, sep, *body])


def _parse_pdf_range_worker(args: tuple[str, int, int]) -> list[dict[str, Any]]:
    """Subprocess worker parsing a page slice of a PDF with PyMuPDF."""
    pdf_path, start_page, end_page = args
    import fitz

    doc = fitz.open(pdf_path)
    results: list[dict[str, Any]] = []
    try:
        for idx in range(start_page, end_page):
            page = doc[idx]
            text_dict = page.get_text("dict")
            headings: list[dict[str, Any]] = []
            lines_out: list[str] = []

            for block in text_dict.get("blocks", []):
                if block.get("type") == 0:
                    for line in block.get("lines", []):
                        spans = line.get("spans", [])
                        line_text = "".join(s.get("text", "") for s in spans).strip()
                        if not line_text:
                            continue
                        max_size = max((float(s.get("size", 11.0)) for s in spans), default=11.0)
                        flags = max((int(s.get("flags", 0)) for s in spans), default=0)
                        if max_size >= 13.5 or (flags & 16 and len(line_text) < 120):
                            headings.append({"text": line_text, "size": max_size, "page": idx + 1})
                        lines_out.append(line_text)

            tables_md: list[str] = []
            try:
                finder = page.find_tables()
                for tbl in getattr(finder, "tables", []):
                    extracted = tbl.extract()
                    md = _table_to_markdown(extracted)
                    if md:
                        tables_md.append(md)
            except Exception:
                pass

            raw_text = "\n".join(lines_out)
            cleaned_text, formulas = _extract_formulas(raw_text)
            has_images = len(page.get_images(full=False)) > 0

            results.append(
                ParsedPage(
                    page_num=idx + 1,
                    text=cleaned_text,
                    tables=tables_md,
                    formulas=formulas,
                    headings=headings,
                    has_images=has_images,
                ).to_dict()
            )
    finally:
        doc.close()
    return results


def _parse_pdf(pdf_path: Path, max_pages: int) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Parse a PDF using a bounded subprocess pool (<=4 workers) and extract TOC."""
    import fitz

    doc = fitz.open(str(pdf_path))
    try:
        total_pages = len(doc)
        if total_pages > max_pages:
            raise ValueError(f"PDF has {total_pages} pages, exceeding max limit of {max_pages}.")
        toc = [{"level": lvl, "title": title, "page": page} for lvl, title, page in doc.get_toc()]
    finally:
        doc.close()

    if total_pages == 0:
        return [], toc

    workers = min(4, os.cpu_count() or 2)
    if total_pages <= 16 or workers <= 1:
        pages = _parse_pdf_range_worker((str(pdf_path), 0, total_pages))
        return pages, toc

    chunk = max(1, (total_pages + workers - 1) // workers)
    ranges = [
        (str(pdf_path), start, min(total_pages, start + chunk))
        for start in range(0, total_pages, chunk)
    ]
    pages_all: list[dict[str, Any]] = []
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for part in pool.map(_parse_pdf_range_worker, ranges, timeout=300):
            pages_all.extend(part)
    pages_all.sort(key=lambda p: p["page_num"])
    return pages_all, toc


def _parse_docx(path: Path) -> list[dict[str, Any]]:
    import docx

    document = docx.Document(str(path))
    lines: list[str] = []
    headings: list[dict[str, Any]] = []
    for p in document.paragraphs:
        txt = p.text.strip()
        if not txt:
            continue
        style_name = (p.style.name or "").lower() if p.style else ""
        if "heading" in style_name:
            headings.append({"text": txt, "size": 16.0, "page": 1})
        lines.append(txt)

    tables_md = []
    for tbl in document.tables:
        rows = [[cell.text.strip() for cell in row.cells] for row in tbl.rows]
        md = _table_to_markdown(rows)
        if md:
            tables_md.append(md)

    cleaned, formulas = _extract_formulas("\n".join(lines))
    return [ParsedPage(page_num=1, text=cleaned, tables=tables_md, formulas=formulas, headings=headings).to_dict()]


def _parse_pptx(path: Path) -> list[dict[str, Any]]:
    from pptx import Presentation

    prs = Presentation(str(path))
    pages: list[dict[str, Any]] = []
    for idx, slide in enumerate(prs.slides, start=1):
        lines: list[str] = []
        headings: list[dict[str, Any]] = []
        tables_md: list[str] = []
        for shape in slide.shapes:
            if getattr(shape, "has_text_frame", False):
                txt = shape.text_frame.text.strip()
                if txt:
                    if shape == getattr(slide.shapes, "title", None):
                        headings.append({"text": txt, "size": 18.0, "page": idx})
                    lines.append(txt)
            if getattr(shape, "has_table", False):
                rows = [[c.text.strip() for c in r.cells] for r in shape.table.rows]
                md = _table_to_markdown(rows)
                if md:
                    tables_md.append(md)
        cleaned, formulas = _extract_formulas("\n".join(lines))
        pages.append(
            ParsedPage(page_num=idx, text=cleaned, tables=tables_md, formulas=formulas, headings=headings).to_dict()
        )
    return pages


def _parse_text(data: bytes) -> list[dict[str, Any]]:
    text = data.decode("utf-8", errors="replace")
    headings: list[dict[str, Any]] = []
    for line in text.splitlines():
        m = re.match(r"^(#{1,3})\s+(.+)$", line.strip())
        if m:
            headings.append({"text": m.group(2).strip(), "size": 20.0 - len(m.group(1)) * 2, "page": 1})

    cleaned, formulas = _extract_formulas(text)
    return [ParsedPage(page_num=1, text=cleaned, formulas=formulas, headings=headings).to_dict()]


def _ocr_image_bytes(data: bytes, mime_type: str, filename: str) -> str:
    """Extract handwritten notes, slide text, equations, and diagram descriptions via Gemini Vision."""
    settings = get_settings()
    model_name = settings.llm_light or settings.llm_main
    if not settings.gemini_api_key or not model_name:
        return f"Uploaded study image: {filename} (enable GEMINI_API_KEY for Vision OCR)."

    from google import genai
    from google.genai import types

    client = genai.Client(api_key=settings.gemini_api_key)
    resp = client.models.generate_content(
        model=model_name,
        contents=[
            types.Part.from_bytes(data=data, mime_type=mime_type),
            (
                "Transcribe all printed and handwritten text from this study image, whiteboard, or slide accurately. "
                "Convert equations into readable math or $$...$$ notation, keep bullet lists clear, "
                "and briefly describe any drawn diagrams or charts. Return study notes text only."
            ),
        ],
    )
    return (resp.text or "").strip() or f"Uploaded study image: {filename}."


def _parse_image(filename: str, data: bytes, ext: str) -> list[dict[str, Any]]:
    mime = MIME_BY_EXT.get(ext, "image/png")
    ocr_text = _ocr_image_bytes(data, mime, filename)
    cleaned, formulas = _extract_formulas(ocr_text)
    return [
        ParsedPage(
            page_num=1,
            text=cleaned or ocr_text,
            formulas=formulas,
            headings=[{"text": Path(filename).stem or "Study Photo", "size": 16.0, "page": 1}],
            has_images=True,
        ).to_dict()
    ]


def parse_file_bytes(
    *, filename: str, data: bytes, temp_path: Path, max_pages: int = 1500
) -> dict[str, Any]:
    """Parse a supported file into normalized pages + TOC metadata."""
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        temp_path.parent.mkdir(parents=True, exist_ok=True)
        temp_path.write_bytes(data)
        try:
            pages, toc = _parse_pdf(temp_path, max_pages=max_pages)
        finally:
            temp_path.unlink(missing_ok=True)
        return {"pages": pages, "toc": toc}
    if ext == ".docx":
        temp_path.parent.mkdir(parents=True, exist_ok=True)
        temp_path.write_bytes(data)
        try:
            pages = _parse_docx(temp_path)
        finally:
            temp_path.unlink(missing_ok=True)
        return {"pages": pages, "toc": []}
    if ext == ".pptx":
        temp_path.parent.mkdir(parents=True, exist_ok=True)
        temp_path.write_bytes(data)
        try:
            pages = _parse_pptx(temp_path)
        finally:
            temp_path.unlink(missing_ok=True)
        return {"pages": pages, "toc": []}
    if ext in {".jpg", ".jpeg", ".png", ".webp"}:
        return {"pages": _parse_image(filename, data, ext), "toc": []}
    return {"pages": _parse_text(data), "toc": []}


def _extract_youtube_id(url: str) -> str | None:
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if "youtu.be" in host:
        return parsed.path.strip("/").split("/")[0] or None
    if "youtube.com" in host:
        if parsed.path == "/watch":
            return parse_qs(parsed.query).get("v", [None])[0]
        if parsed.path.startswith("/shorts/") or parsed.path.startswith("/embed/"):
            return parsed.path.split("/")[2] if len(parsed.path.split("/")) > 2 else None
    return None


def parse_link_url(raw_url: str) -> dict[str, Any]:
    """Fetch and parse a web page or YouTube transcript after SSRF validation (F6)."""
    safe_url = validate_safe_url(raw_url)
    yt_id = _extract_youtube_id(safe_url)
    if yt_id:
        from youtube_transcript_api import YouTubeTranscriptApi

        if hasattr(YouTubeTranscriptApi, "get_transcript"):
            transcript = YouTubeTranscriptApi.get_transcript(yt_id)
            text = " ".join(seg.get("text", "") for seg in transcript).strip()
        else:
            yt_api = YouTubeTranscriptApi()
            try:
                fetched = yt_api.fetch(yt_id)
            except Exception:
                tlist = yt_api.list(yt_id)
                first_t = next(iter(tlist), None)
                if first_t is None:
                    raise ValueError("No transcript available for this YouTube video.")
                fetched = first_t.fetch()
            raw_segments = fetched.to_raw_data() if hasattr(fetched, "to_raw_data") else fetched
            text = " ".join(
                (seg.get("text", "") if isinstance(seg, dict) else getattr(seg, "text", ""))
                for seg in raw_segments
            ).strip()
        if not text:
            raise ValueError("No transcript available for this YouTube video.")
        return {"pages": [ParsedPage(page_num=1, text=text).to_dict()], "toc": []}

    import trafilatura

    _final_url, raw_bytes = fetch_url_safely(safe_url)
    downloaded = raw_bytes.decode("utf-8", errors="replace")
    extracted = trafilatura.extract(downloaded, include_tables=True) or ""
    if not extracted.strip():
        raise ValueError("No readable text extracted from web page.")
    return {"pages": [ParsedPage(page_num=1, text=extracted.strip()).to_dict()], "toc": []}
