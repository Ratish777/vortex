import asyncio
from pathlib import Path

from app.scripts.ensure_atlas_indexes import build_vector_index_definition, ensure_all_indexes
from app.scripts.seed_demo_desk import seed_demo_desk
from app.stores.file_store import LocalFileStore
from eval.run_eval import evaluate_matrix, format_markdown_table
from eval.textbook_30p import EVAL_QUESTIONS_30, TEXTBOOK_PAGES
from tests.test_chat_p3 import SemanticTestEmbedder
from tests.test_ingestion_p2 import FakeDB


def test_p8_section16_eval_matrix_meets_target() -> None:
    rows = asyncio.run(
        evaluate_matrix(pages=TEXTBOOK_PAGES, questions=EVAL_QUESTIONS_30, mode="offline")
    )
    assert len(rows) == 6
    best = rows[-1]
    assert best["hit_rate_at_8"] >= 85.0
    assert best["mrr"] > 0.5
    print("\n" + format_markdown_table(rows, "offline"))


def test_p8_demo_desk_and_atlas_index_definitions(tmp_path: Path) -> None:
    db = FakeDB()
    store = LocalFileStore(tmp_path / "demo_files")

    idx_def = build_vector_index_definition("gemini-embedding-001:768")
    assert idx_def["type"] == "vectorSearch"
    assert idx_def["definition"]["fields"][0]["numDimensions"] == 768

    # Ensure index helper runs cleanly even on FakeDB without create_search_index
    asyncio.run(ensure_all_indexes(db))  # type: ignore[arg-type]

    desk_id = asyncio.run(
        seed_demo_desk(
            db=db,  # type: ignore[arg-type]
            file_store=store,
            user_id="demo-user",
            embedder=SemanticTestEmbedder(),
        )
    )
    assert desk_id
    assert len(db.desks.docs) == 1
    assert len(db.sources.docs) == 1
    assert len(db.messages.docs) >= 1


def test_p8_deployment_manifests_exist() -> None:
    repo_root = Path(__file__).resolve().parents[2]
    for rel in [
        "backend/Dockerfile",
        "render.yaml",
        "docker-compose.yml",
        "DEPLOYMENT.md",
        "mobile/vercel.json",
        "mobile/netlify.toml",
        "mobile/eas.json",
    ]:
        assert (repo_root / rel).exists(), f"Missing deployment file: {rel}"
