from abc import ABC, abstractmethod
from typing import Any


class JobRunner(ABC):
    """Background job queue interface (F2). Implemented by MongoJobRunner and later RqJobRunner."""

    @abstractmethod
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
        """Create a queued job record and return it."""

    @abstractmethod
    async def claim_next(self, worker_id: str, lock_seconds: int = 120) -> dict[str, Any] | None:
        """Atomically claim the next queued or expired-lock running job."""

    @abstractmethod
    async def update_stage(
        self,
        job_id: Any,
        stage: str,
        stage_status: str,
        progress: float,
        *,
        worker_id: str | None = None,
    ) -> None:
        """Persist stage progress and extend lock so jobs resume cleanly after crashes."""

    @abstractmethod
    async def complete(self, job_id: Any, result_ref: str = "") -> None:
        """Mark a job completed."""

    @abstractmethod
    async def fail(self, job_id: Any, error: str) -> None:
        """Mark a job failed with last_error."""
