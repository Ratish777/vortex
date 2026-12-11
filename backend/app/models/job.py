from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field

INGEST_STAGES = [
    "uploaded",
    "validated",
    "parsed",
    "outlined",
    "chunked",
    "embedded",
    "indexed",
    "searchable",
    "enriched",
    "overview_ready",
]


class StageRecord(BaseModel):
    """Per-stage progress and timing record."""

    name: str
    status: str = "pending"  # pending | running | completed | failed | skipped
    started: datetime | None = None
    ended: datetime | None = None


class JobOut(BaseModel):
    """Job status returned to clients for polling."""

    id: str
    user_id: str
    desk_id: str
    source_id: str = ""
    kind: str  # ingest | studio | audio | reembed
    status: str = "queued"  # queued | running | completed | failed
    stage: str = "uploaded"
    progress: float = 0.0
    stages: list[StageRecord] = Field(default_factory=list)
    attempts: int = 0
    last_error: str = ""
    result_ref: str = ""
    created_at: datetime
    updated_at: datetime


def job_doc_to_out(doc: dict[str, Any]) -> JobOut:
    """Convert a MongoDB job document to JobOut."""
    return JobOut(
        id=str(doc["_id"]),
        user_id=doc["user_id"],
        desk_id=doc["desk_id"],
        source_id=doc.get("source_id", ""),
        kind=doc.get("kind", "ingest"),
        status=doc.get("status", "queued"),
        stage=doc.get("stage", "uploaded"),
        progress=float(doc.get("progress", 0.0)),
        stages=[StageRecord(**s) for s in doc.get("stages", [])],
        attempts=int(doc.get("attempts", 0)),
        last_error=doc.get("last_error", ""),
        result_ref=doc.get("result_ref", ""),
        created_at=doc.get("created_at", datetime.now(timezone.utc)),
        updated_at=doc.get("updated_at", datetime.now(timezone.utc)),
    )
