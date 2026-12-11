import argparse
import asyncio
import json
from pathlib import Path
import time
from typing import Any

from app.config import get_settings
from app.providers.gemini import GeminiProvider
from app.providers.local_embed import LocalSentenceEmbedder
from app.services.ingestion.chunking import _recursive_split
from app.services.ingestion.parsing import parse_file_bytes
from app.services.retrieval import _lexical_overlap_rerank, _tokenize, reciprocal_rank_fusion
from app.stores.vector_store import _cosine_top_k
from eval.textbook_30p import EVAL_QUESTIONS_30, TEXTBOOK_PAGES

EVAL_CONFIGS = [
    {"name": "400 tok | no overlap | vector | no rerank", "chars": 1600, "overlap": 0, "hybrid": False, "rerank": False},
    {"name": "400 tok | overlap | vector | no rerank", "chars": 1600, "overlap": 200, "hybrid": False, "rerank": False},
    {"name": "800 tok | no overlap | vector | no rerank", "chars": 3200, "overlap": 0, "hybrid": False, "rerank": False},
    {"name": "800 tok | overlap | vector | no rerank", "chars": 3200, "overlap": 400, "hybrid": False, "rerank": False},
    {"name": "800 tok | overlap | hybrid (RRF) | no rerank", "chars": 3200, "overlap": 400, "hybrid": True, "rerank": False},
    {"name": "800 tok | overlap | hybrid (RRF) | rerank", "chars": 3200, "overlap": 400, "hybrid": True, "rerank": True},
]


def _build_chunks(pages: list[dict[str, Any]], chars: int, overlap: int) -> list[dict[str, Any]]:
    chunks: list[dict[str, Any]] = []
    idx = 0
    for p in pages:
        text = p.get("text", "")
        parts = _recursive_split(text, target_chars=chars, overlap_chars=overlap) or [text]
        for part in parts:
            idx += 1
            chunks.append(
                {
                    "_id": f"c_{idx}",
                    "chunk_hash": f"h_{idx}",
                    "page": int(p.get("page_num", 1)),
                    "heading_path": p.get("chapter", ""),
                    "text": part,
                    "embed_text": f"{p.get('chapter', '')}\n\n{part}".strip(),
                }
            )
    return chunks


async def evaluate_matrix(
    *,
    pages: list[dict[str, Any]],
    questions: list[dict[str, Any]],
    mode: str = "offline",
) -> list[dict[str, Any]]:
    """Run all Section 16 configurations and measure Hit-Rate@8, MRR, and ingest time/100p."""
    embedder = GeminiProvider() if mode == "cloud" else LocalSentenceEmbedder()
    model = get_settings().embed_model if mode == "cloud" else "local-eval"
    dims = 768 if mode == "cloud" else 384

    q_texts = [q["question"] for q in questions]
    q_vecs = [await embedder.embed_query(qt, model=model, dims=dims) for qt in q_texts]

    results: list[dict[str, Any]] = []
    num_pages = max(len(pages), 1)

    for cfg in EVAL_CONFIGS:
        t0 = time.perf_counter()
        chunks = _build_chunks(pages, cfg["chars"], cfg["overlap"])
        c_vecs = await embedder.embed_documents([c["embed_text"] for c in chunks], model=model, dims=dims)
        for c, v in zip(chunks, c_vecs):
            c["embedding"] = v
        ingest_elapsed = time.perf_counter() - t0
        sec_per_100p = (ingest_elapsed / num_pages) * 100.0

        hits = 0
        rr_sum = 0.0
        for q, q_vec in zip(questions, q_vecs):
            vec_top20 = _cosine_top_k(chunks, q_vec, 20)
            candidates = vec_top20
            if cfg["hybrid"]:
                q_toks = _tokenize(q["question"])
                kw_top20 = sorted(
                    chunks,
                    key=lambda d: len(q_toks & _tokenize(d["text"] + " " + d["heading_path"])),
                    reverse=True,
                )[:20]
                candidates = reciprocal_rank_fusion(vec_top20, kw_top20)[:20]

            final_top8 = (
                _lexical_overlap_rerank(q["question"], candidates, 8)
                if cfg["rerank"]
                else candidates[:8]
            )

            target_page = int(q["page"])
            rank = next((i + 1 for i, c in enumerate(final_top8) if int(c["page"]) == target_page), None)
            if rank is not None:
                hits += 1
                rr_sum += 1.0 / rank

        total_q = max(len(questions), 1)
        results.append(
            {
                "config": cfg["name"],
                "chunks": len(chunks),
                "hit_rate_at_8": round((hits / total_q) * 100.0, 2),
                "mrr": round(rr_sum / total_q, 4),
                "ingest_sec_per_100_pages": round(sec_per_100p, 3),
            }
        )
    return results


def format_markdown_table(rows: list[dict[str, Any]], mode: str) -> str:
    header = (
        f"# Vortex RAG Evaluation Results ({mode} mode)\n\n"
        "| Configuration | Chunks | Hit-Rate@8 | MRR | Ingest s / 100 pages |\n"
        "| --- | ---: | ---: | ---: | ---: |\n"
    )
    lines = [
        f"| {r['config']} | {r['chunks']} | {r['hit_rate_at_8']:.2f}% | {r['mrr']:.4f} | {r['ingest_sec_per_100_pages']:.3f}s |"
        for r in rows
    ]
    return header + "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Section 16 Vortex RAG evaluation matrix.")
    parser.add_argument("--mode", choices=["offline", "cloud"], default="offline")
    parser.add_argument("--pdf", default="", help="Optional path to real PDF textbook")
    parser.add_argument("--questions", default="", help="Optional JSON file [{question, page}]")
    parser.add_argument("--out", default="eval/EVALUATION_REPORT.md")
    args = parser.parse_args()

    pages = TEXTBOOK_PAGES
    if args.pdf:
        pdf_path = Path(args.pdf)
        parsed = parse_file_bytes(
            filename=pdf_path.name,
            data=pdf_path.read_bytes(),
            temp_path=pdf_path,
        )
        pages = parsed["pages"]

    questions = EVAL_QUESTIONS_30
    if args.questions:
        questions = json.loads(Path(args.questions).read_text(encoding="utf-8"))

    rows = asyncio.run(evaluate_matrix(pages=pages, questions=questions, mode=args.mode))
    md = format_markdown_table(rows, args.mode)
    Path(args.out).write_text(md, encoding="utf-8")
    print(md)


if __name__ == "__main__":
    main()
