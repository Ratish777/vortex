import asyncio
from datetime import datetime, timezone
import gzip
import json
from typing import Any

from bson import json_util
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.db import get_db
from app.stores.file_store import FileStore, get_file_store
from app.stores.vector_store import chunk_collection_name

CORE_COLLECTIONS = [
    "users",
    "desks",
    "sources",
    "jobs",
    "outline",
    "messages",
    "studio_items",
]


async def export_database_backup(
    db: AsyncIOMotorDatabase,
    file_store: FileStore,
) -> tuple[str, bytes]:
    """
    Export core collections (plus active chunks collections) to a gzipped JSON
    archive and persist it to FileStore (local folder or R2/S3, F14).
    """
    col_names = list(CORE_COLLECTIONS)
    settings = get_settings()
    for ek in [
        settings.embed_key,
        f"local:{settings.local_embed_model}:{settings.local_embed_dims}",
    ]:
        cname = chunk_collection_name(ek)
        if cname not in col_names:
            col_names.append(cname)

    # Also discover extra chunks_* collections when running against real MongoDB
    if hasattr(db, "list_collection_names"):
        try:
            real_cols = await db.list_collection_names()
            for c in real_cols:
                if c.startswith("chunks_") and c not in col_names:
                    col_names.append(c)
        except Exception:
            pass

    dump: dict[str, Any] = {
        "format": "vortex-backup-v1",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "collections": {},
    }
    for name in col_names:
        docs = await db[name].find({}).to_list(length=50000)
        dump["collections"][name] = json.loads(json_util.dumps(docs))

    raw_bytes = gzip.compress(json.dumps(dump).encode("utf-8"))
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    key = f"backups/vortex_backup_{ts}.json.gz"
    await file_store.save(key, raw_bytes, "application/gzip")
    return key, raw_bytes


async def restore_database_backup(db: AsyncIOMotorDatabase, archive_bytes: bytes) -> dict[str, int]:
    """Restore collections from a gzipped backup archive (F14)."""
    payload = json.loads(gzip.decompress(archive_bytes).decode("utf-8"))
    counts: dict[str, int] = {}
    for col_name, raw_docs in payload.get("collections", {}).items():
        docs = json_util.loads(json.dumps(raw_docs))
        restored = 0
        for doc in docs:
            try:
                await db[col_name].insert_one(doc)
                restored += 1
            except Exception:
                pass
        counts[col_name] = restored
    return counts


async def export_demo_desk(db: AsyncIOMotorDatabase, user_id: str, desk_id: str) -> dict[str, Any]:
    """Export a single Desk snapshot for reproducible demos (F14)."""
    from bson import ObjectId

    desk = await db.desks.find_one({"_id": ObjectId(desk_id), "user_id": user_id})
    sources = await db.sources.find({"desk_id": desk_id, "user_id": user_id}).to_list(length=500)
    outline = await db.outline.find_one({"desk_id": desk_id})
    messages = await db.messages.find({"desk_id": desk_id, "user_id": user_id}).to_list(length=500)
    studio = await db.studio_items.find({"desk_id": desk_id, "user_id": user_id}).to_list(length=500)
    return json.loads(
        json_util.dumps(
            {
                "format": "vortex-demo-desk-v1",
                "desk": desk,
                "sources": sources,
                "outline": outline,
                "messages": messages,
                "studio_items": studio,
            }
        )
    )


if __name__ == "__main__":
    async def _run() -> None:
        key, raw = await export_database_backup(get_db(), get_file_store())
        print(f"Backup saved to {key} ({len(raw)} bytes)")

    asyncio.run(_run())
