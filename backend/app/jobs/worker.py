import asyncio
import logging
import os
import uuid

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.db import get_db
from app.jobs.mongo_runner import MongoJobRunner
from app.logging_config import job_id_ctx
from app.services.ingestion.pipeline import run_ingest_job, run_reembed_job
from app.services.studio.job_runner import run_studio_job
from app.stores.file_store import FileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore

logger = logging.getLogger("vortex.worker")


async def process_one_job(
    *,
    db: AsyncIOMotorDatabase,
    file_store: FileStore,
    worker_id: str | None = None,
) -> bool:
    """Claim and run at most one queued/expired job. Returns True if a job was processed."""
    wid = worker_id or f"worker-{os.getpid()}-{uuid.uuid4().hex[:6]}"
    runner = MongoJobRunner(db)
    job = await runner.claim_next(worker_id=wid)
    if not job:
        return False

    token = job_id_ctx.set(str(job["_id"]))
    try:
        vector_store = AtlasVectorStore(db)
        if job.get("kind") == "ingest":
            await run_ingest_job(
                job=job,
                db=db,
                file_store=file_store,
                vector_store=vector_store,
                runner=runner,
                worker_id=wid,
            )
        elif job.get("kind") == "reembed":
            await run_reembed_job(
                job=job,
                db=db,
                vector_store=vector_store,
                runner=runner,
                worker_id=wid,
            )
        elif job.get("kind") in {"studio", "audio"}:
            await run_studio_job(
                job=job,
                db=db,
                runner=runner,
                worker_id=wid,
                file_store=file_store,
            )
        else:
            await runner.fail(job["_id"], f"Unsupported job kind: {job.get('kind')}")
        return True
    finally:
        job_id_ctx.reset(token)


async def run_worker_loop(poll_interval: float = 1.5) -> None:
    """Long-running worker loop (`python -m app.jobs.worker`)."""
    db = get_db()
    file_store = get_file_store()
    wid = f"worker-{os.getpid()}-{uuid.uuid4().hex[:6]}"
    logger.info("Starting Vortex worker %s", wid)
    while True:
        try:
            did_work = await process_one_job(db=db, file_store=file_store, worker_id=wid)
            if not did_work:
                await asyncio.sleep(poll_interval)
        except Exception as exc:
            logger.exception("Worker loop error: %s", exc)
            await asyncio.sleep(poll_interval)


if __name__ == "__main__":
    asyncio.run(run_worker_loop())
