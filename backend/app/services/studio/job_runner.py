from typing import Any

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.jobs.mongo_runner import MongoJobRunner
from app.providers.base import LLM
from app.services.studio.audio import render_audio_overview
from app.services.studio.generators import (
    compute_source_set_hash,
    generate_studio_content,
    load_scope_chunks,
)
from app.stores.file_store import FileStore


async def run_studio_job(
    *,
    job: dict[str, Any],
    db: AsyncIOMotorDatabase,
    runner: MongoJobRunner,
    worker_id: str,
    file_store: FileStore | None = None,
    llm_client: LLM | None = None,
) -> dict[str, Any]:
    """Execute a queued Studio generation or regeneration job (F8, F11)."""
    job_id = job["_id"]
    user_id = job["user_id"]
    desk_id = job["desk_id"]
    params = job.get("params") or {}
    item_id = str(params.get("item_id", ""))
    count = int(params.get("count", 10))

    if not ObjectId.is_valid(item_id):
        await runner.fail(job_id, "Invalid or missing Studio item_id.")
        return {}

    item = await db.studio_items.find_one(
        {"_id": ObjectId(item_id), "user_id": user_id, "desk_id": desk_id}
    )
    if not item:
        await runner.fail(job_id, "Studio item not found.")
        return {}

    desk = await db.desks.find_one({"_id": ObjectId(desk_id), "user_id": user_id})
    embed_key = (desk or {}).get("embed_key") or get_settings().embed_key
    scope = item.get("scope") or {}

    try:
        await runner.update_stage(job_id, "running", "running", 0.35, worker_id=worker_id)
        chunks = await load_scope_chunks(
            db=db,
            user_id=user_id,
            desk_id=desk_id,
            embed_key=embed_key,
            chapter_id=scope.get("chapter_id", ""),
            topic_id=scope.get("topic_id", ""),
        )
        source_set_hash = await compute_source_set_hash(db, user_id, desk_id)
        content, used_model = await generate_studio_content(
            db=db,
            tool=item["tool"],
            chunks=chunks,
            scope_label=scope.get("label") or "All Sources",
            count=count,
            llm_client=llm_client,
        )

        audio_key = item.get("audio_key", "")
        if item["tool"] == "audio" and file_store is not None:
            turns = content.get("turns") or []
            audio_bytes, ext, mime = await render_audio_overview(turns)
            audio_key = f"users/{user_id}/desks/{desk_id}/audio/{item_id}.{ext}"
            await file_store.save(audio_key, audio_bytes, mime)

        await db.studio_items.update_one(
            {"_id": item["_id"], "user_id": user_id},
            {
                "$set": {
                    "content": content,
                    "audio_key": audio_key,
                    "model": used_model,
                    "source_set_hash": source_set_hash,
                    "stale": False,
                    "status": "ready",
                    "error": "",
                }
            },
        )
        await runner.update_stage(job_id, "completed", "completed", 1.0, worker_id=worker_id)
        await runner.complete(job_id, result_ref=item_id)
        return content
    except Exception as exc:
        await db.studio_items.update_one(
            {"_id": item["_id"], "user_id": user_id},
            {"$set": {"status": "failed", "error": str(exc)[:400]}},
        )
        await runner.fail(job_id, str(exc))
        raise
