import argparse
import asyncio
from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.db import get_db
from app.jobs.mongo_runner import MongoJobRunner
from app.services.ingestion.pipeline import run_ingest_job
from app.stores.file_store import FileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore

DEMO_TEXTBOOK = """# Chapter 1: Asymptotic Complexity and Recurrences
Big-O notation characterizes the upper bound of an algorithm's growth rate as input size n approaches infinity.
The Master Theorem solves divide-and-conquer recurrences of the form T(n) = a T(n/b) + f(n), where a >= 1 and b > 1.
Merge Sort splits an array into two halves (a=2, b=2) and merges in linear time f(n)=O(n), yielding O(n log n) worst-case complexity.

# Chapter 2: Shortest Paths and Greedy Algorithms
Dijkstra's single-source shortest path algorithm maintains a min-priority queue of unvisited vertices.
With a binary heap, Dijkstra's algorithm runs in O((V + E) log V) time when all edge weights are non-negative.
Bellman-Ford relaxes every edge V-1 times in O(VE) time and detects negative-weight cycles reachable from the source.

# Chapter 3: Dynamic Programming and Memoization
Dynamic programming solves problems exhibiting optimal substructure and overlapping subproblems.
Bottom-up tabulation computes subproblems iteratively in topological order, avoiding recursion stack overhead.
The 0/1 Knapsack problem with capacity W and n items runs in pseudo-polynomial O(nW) time using a 2D DP table.
""".encode("utf-8")


async def seed_demo_desk(
    *,
    db: AsyncIOMotorDatabase,
    file_store: FileStore,
    user_id: str,
    embedder: Any = None,
) -> str:
    """Create and ingest a ready-to-demo Algorithms Desk for a user (section 14, F14)."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    desk_oid = ObjectId()
    desk_id = str(desk_oid)

    await db.desks.insert_one(
        {
            "_id": desk_oid,
            "user_id": user_id,
            "title": "Demo: Algorithms & Data Structures",
            "description": "Pre-processed textbook Desk for instant demo",
            "color": "#4F46E5",
            "embed_key": f"local:{settings.local_embed_model}:{settings.local_embed_dims}"
            if not settings.gemini_api_key
            else settings.embed_key,
            "source_count": 1,
            "archived": False,
            "created_at": now,
            "updated_at": now,
        }
    )

    source_oid = ObjectId()
    key = f"users/{user_id}/desks/{desk_id}/{source_oid}_algorithms_demo.md"
    await file_store.save(key, DEMO_TEXTBOOK, "text/markdown")
    await db.sources.insert_one(
        {
            "_id": source_oid,
            "desk_id": desk_id,
            "user_id": user_id,
            "type": "file",
            "name": "algorithms_demo.md",
            "url": "",
            "mime": "text/markdown",
            "size": len(DEMO_TEXTBOOK),
            "file_hash": "",
            "storage_key": key,
            "status": "uploaded",
            "pages": 0,
            "error": "",
            "version": 1,
            "created_at": now,
        }
    )

    runner = MongoJobRunner(db)
    job = await runner.enqueue(user_id=user_id, desk_id=desk_id, kind="ingest", source_id=str(source_oid))
    await run_ingest_job(
        job=job,
        db=db,
        file_store=file_store,
        vector_store=AtlasVectorStore(db),
        runner=runner,
        worker_id="demo-seeder",
        embedder=embedder,
    )
    return desk_id


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed a pre-processed Demo Desk.")
    parser.add_argument("--user-id", required=True, help="Firebase UID of the target user")
    args = parser.parse_args()

    async def _main() -> None:
        desk_id = await seed_demo_desk(db=get_db(), file_store=get_file_store(), user_id=args.user_id)
        print(f"Seeded Demo Desk: {desk_id}")

    asyncio.run(_main())
