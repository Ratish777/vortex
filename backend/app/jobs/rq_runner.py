from typing import Any

from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.jobs.mongo_runner import MongoJobRunner


class RqJobRunner(MongoJobRunner):
    """
    Redis + RQ job runner sharing the same MongoDB job records (F2).
    Persists job state/stages in MongoDB while pushing job IDs onto an RQ queue
    when REDIS_URL is configured and `rq` / `redis` are installed.
    """

    def __init__(self, db: AsyncIOMotorDatabase, redis_url: str | None = None) -> None:
        super().__init__(db)
        self.redis_url = (redis_url or get_settings().redis_url).strip()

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
        doc = await super().enqueue(
            user_id=user_id,
            desk_id=desk_id,
            kind=kind,
            source_id=source_id,
            params=params,
            stages=stages,
        )
        if self.redis_url:
            try:
                from redis import Redis
                from rq import Queue

                conn = Redis.from_url(self.redis_url)
                q = Queue("vortex", connection=conn)
                q.enqueue("app.jobs.rq_runner.run_rq_job_by_id", str(doc["_id"]))
            except ImportError:
                pass
        return doc
