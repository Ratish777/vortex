import hashlib
from typing import Any


_SPLITTER = None


def _get_llama_splitter():
    global _SPLITTER
    if _SPLITTER is not None:
        return _SPLITTER
    try:
        from llama_index.core.node_parser import SentenceSplitter

        # Use str.split tokenizer so SentenceSplitter never stalls trying to fetch tiktoken offline.
        _SPLITTER = SentenceSplitter(chunk_size=600, chunk_overlap=80, tokenizer=str.split)
    except Exception:
        _SPLITTER = False
    return _SPLITTER


def _recursive_split(text: str, target_chars: int = 3200, overlap_chars: int = 400) -> list[str]:
    """
    Split text using LlamaIndex SentenceSplitter when available, falling back
    to paragraph -> line -> sentence boundary splitting (~800 tokens, ~100 overlap).
    """
    text = text.strip()
    if not text:
        return []
    if len(text) <= target_chars:
        return [text]

    splitter = _get_llama_splitter()
    if splitter:
        try:
            parts = splitter.split_text(text)
            if parts:
                return [p.strip() for p in parts if p.strip()]
        except Exception:
            pass

    # Clean deterministic fallback splitting on paragraph, line, and sentence boundaries.
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(len(text), start + target_chars)
        if end < len(text):
            for sep in ("\n\n", "\n", ". ", " "):
                pos = text.rfind(sep, start + target_chars // 2, end)
                if pos > start:
                    end = pos + len(sep)
                    break
        part = text[start:end].strip()
        if part:
            chunks.append(part)
        if end >= len(text):
            break
        start = max(start + 1, end - overlap_chars)
    return chunks


def _find_chapter_topic(
    page_num: int, outline_tree: list[dict[str, Any]]
) -> tuple[str, str, str]:
    """Resolve (chapter_id, topic_id, heading_path) for a given page number."""
    for ch in outline_tree:
        if ch["page_start"] <= page_num <= ch["page_end"]:
            for tp in ch.get("topics", []):
                if tp["page_start"] <= page_num <= tp["page_end"]:
                    return ch["id"], tp["id"], f"{ch['title']} > {tp['title']}"
            return ch["id"], "", ch["title"]
    if outline_tree:
        ch = outline_tree[0]
        return ch["id"], "", ch["title"]
    return "", "", "Document"


def compute_chunk_hash(kind: str, text: str) -> str:
    """Deterministic content hash for embedding cache and deduplication."""
    return hashlib.sha256(f"{kind}\n{text}".encode("utf-8")).hexdigest()


def build_chunks_for_source(
    *,
    pages: list[dict[str, Any]],
    outline_tree: list[dict[str, Any]],
    user_id: str,
    desk_id: str,
    source_id: str,
) -> list[dict[str, Any]]:
    """
    Build structure-aware chunks from parsed pages and outline:
    - Tables and formulas are never split.
    - Prepends `Chapter > Topic` to `embed_text` only.
    """
    chunks: list[dict[str, Any]] = []
    seen_hashes: set[str] = set()

    def _add_chunk(kind: str, text: str, page_num: int, ch_id: str, tp_id: str, heading_path: str) -> None:
        clean = text.strip()
        if not clean:
            return
        c_hash = compute_chunk_hash(kind, f"p{page_num}:{clean}")
        if c_hash in seen_hashes:
            return
        seen_hashes.add(c_hash)
        chunks.append(
            {
                "user_id": user_id,
                "desk_id": desk_id,
                "source_id": source_id,
                "chunk_hash": c_hash,
                "page": page_num,
                "chapter_id": ch_id,
                "topic_id": tp_id,
                "heading_path": heading_path,
                "kind": kind,
                "text": clean,
                "embed_text": f"{heading_path}\n\n{clean}",
            }
        )

    for page in pages:
        page_num = int(page.get("page_num", 1))
        ch_id, tp_id, heading_path = _find_chapter_topic(page_num, outline_tree)

        for tbl in page.get("tables", []):
            _add_chunk("table", tbl, page_num, ch_id, tp_id, heading_path)

        for formula in page.get("formulas", []):
            _add_chunk("formula", formula, page_num, ch_id, tp_id, heading_path)

        for part in _recursive_split(page.get("text", "")):
            _add_chunk("text", part, page_num, ch_id, tp_id, heading_path)

    return chunks
