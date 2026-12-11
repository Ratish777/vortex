from datetime import datetime, timedelta, timezone
from typing import Any

from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ASCENDING, ReturnDocument

from app.jobs.runner import JobRunner
from app.models.job import INGEST_STAGES


class MongoJobRunner(JobRunner):
    """MongoDB-backed job runner with lock + expiry claiming and stage resume (F2)."""

    def __init__(self, db: AsyncIOMotorDatabase) -> None:
        self.db = db

    async def enqueue(
        self,
        *,
        user_id: str,
        desk_id: str,
        kind: str,
        source_id: str = "",
        params: dict[str, Any] | None = None,
        stages: list[str] | None = None,
    ) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        stage_names = stages or (INGEST_STAGES if kind == "ingest" else ["queued", "running", "completed"])
        stage_records = []
        for idx, name in enumerate(stage_names):
            is_first = idx == 0 and kind == "ingest"
            stage_records.append(
                {
                    "name": name,
                    "status": "completed" if is_first else "pending",
                    "started": now if is_first else None,
                    "ended": now if is_first else None,
                }
            )

        doc: dict[str, Any] = {
            "user_id": user_id,
            "desk_id": desk_id,
            "source_id": source_id,
            "kind": kind,
            "status": "queued",
            "stage": stage_names[0] if stage_names else "queued",
            "progress": 0.1 if kind == "ingest" else 0.0,
            "stages": stage_records,
            "attempts": 0,
            "last_error": "",
            "params": params or {},
            "result_ref": "",
            "locked_by": None,
            "locked_until": None,
            "created_at": now,
            "updated_at": now,
        }
        res = await self.db.jobs.insert_one(doc)
        doc["_id"] = res.inserted_id
        return doc

    async def claim_next(self, worker_id: str, lock_seconds: int = 120) -> dict[str, Any] | None:
        now = datetime.now(timezone.utc)
        lock_until = now + timedelta(seconds=lock_seconds)
        query = {
            "$or": [
                {"status": "queued"},
                {"status": "running", "locked_until": {"$lt": now}},
            ]
        }
        return await self.db.jobs.find_one_and_update(
            query,
            {
                "$set": {
                    "status": "running",
                    "locked_by": worker_id,
                    "locked_until": lock_until,
                    "updated_at": now,
                },
                "$inc": {"attempts": 1},
            },
            sort=[("created_at", ASCENDING)],
            return_document=ReturnDocument.AFTER,
        )

    async def update_stage(
        self,
        job_id: Any,
        stage: str,
        stage_status: str,
        progress: float,
        *,
        worker_id: str | None = None,
    ) -> None:
        now = datetime.now(timezone.utc)
        doc = await self.db.jobs.find_one({"_id": job_id})
        if not doc:
            return
        stages = doc.get("stages", [])
        for s in stages:
            if s["name"] == stage:
                if stage_status == "running" and s.get("started") is None:
                    s["started"] = now
                if stage_status in {"completed", "failed", "skipped"}:
                    if s.get("started") is None:
                        s["started"] = now
                    s["ended"] = now
                s["status"] = stage_status
                break

        updates: dict[str, Any] = {
            "stage": stage,
            "progress": progress,
            "stages": stages,
            "updated_at": now,
            "locked_until": now + timedelta(seconds=120),
        }
        if worker_id:
            updates["locked_by"] = worker_id

        await self.db.jobs.update_one({"_id": job_id}, {"$set": updates})

    async def complete(self, job_id: Any, result_ref: str = "") -> None:
        now = datetime.now(timezone.utc)
        await self.db.jobs.update_one(
            {"_id": job_id},
            {
                "$set": {
                    "status": "completed",
                    "progress": 1.0,
                    "result_ref": result_ref,
                    "locked_by": None,
                    "locked_until": None,
                    "updated_at": now,
                }
            },
        )

    async def fail(self, job_id: Any, error: str) -> None:
        now = datetime.now(timezone.utc)
        doc = await self.db.jobs.find_one({"_id": job_id})
        stages = (doc or {}).get("stages", [])
        current_stage = (doc or {}).get("stage", "")
        for s in stages:
            if s["name"] == current_stage and s.get("status") == "running":
                s["status"] = "failed"
                s["ended"] = now

        await self.db.jobs.update_one(
            {"_id": job_id},
            {
                "$set": {
                    "status": "failed",
                    "last_error": error[:1000],
                    "stages": stages,
                    "locked_by": None,
                    "locked_until": None,
                    "updated_at": now,
                }
            },
        )
