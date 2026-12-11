import asyncio
from typing import Any

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.db import ensure_indexes, get_db
from app.stores.vector_store import AtlasVectorStore, chunk_collection_name


def build_vector_index_definition(embed_key: str) -> dict[str, Any]:
    """Return the MongoDB Atlas Vector Search index definition for an embed_key (F4)."""
    _, _, dims_str = embed_key.partition(":")
    dims = int(dims_str) if dims_str.isdigit() else 768
    return {
        "name": f"vector_{chunk_collection_name(embed_key)}",
        "type": "vectorSearch",
        "definition": {
            "fields": [
                {
                    "type": "vector",
                    "path": "embedding",
                    "numDimensions": dims,
                    "similarity": "cosine",
                },
                {"type": "filter", "path": "user_id"},
                {"type": "filter", "path": "desk_id"},
                {"type": "filter", "path": "chapter_id"},
                {"type": "filter", "path": "topic_id"},
            ]
        },
    }


async def ensure_all_indexes(db: AsyncIOMotorDatabase) -> list[str]:
    """Ensure core Mongo indexes and Atlas Vector Search indexes for online & local embed keys."""
    await ensure_indexes(db)
    settings = get_settings()
    vs = AtlasVectorStore(db)
    embed_keys = [
        settings.embed_key,
        f"local:{settings.local_embed_model}:{settings.local_embed_dims}",
    ]
    created: list[str] = []
    for ek in embed_keys:
        await vs.ensure_collection_indexes(ek)
        col_name = chunk_collection_name(ek)
        definition = build_vector_index_definition(ek)
        try:
            col = db[col_name]
            if hasattr(col, "create_search_index"):
                await col.create_search_index(definition)
                created.append(definition["name"])
        except Exception:
            # Atlas Search index may already exist or require Atlas Local / M0 search daemon.
            pass
    return created


if __name__ == "__main__":
    async def _main() -> None:
        names = await ensure_all_indexes(get_db())
        print(f"Indexes ensured. Vector indexes created: {names}")

    asyncio.run(_main())
