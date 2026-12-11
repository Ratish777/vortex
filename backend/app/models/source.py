from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


class LinkSourceCreate(BaseModel):
    """Payload for adding a web or YouTube link source."""

    url: str = Field(min_length=8, max_length=2048)
    name: str = Field(default="", max_length=200)


class UploadUrlRequest(BaseModel):
    """Payload for requesting a signed upload URL when deployed with S3/R2."""

    filename: str = Field(min_length=1, max_length=255)
    mime: str = "application/octet-stream"


class UploadUrlResponse(BaseModel):
    """Response for signed upload URL requests."""

    storage_key: str
    upload_url: str | None


class ConfirmUploadRequest(BaseModel):
    """Payload confirming a direct-to-S3/R2 presigned upload (F1)."""

    storage_key: str = Field(min_length=5, max_length=500)
    filename: str = Field(min_length=1, max_length=255)
    mime: str = "application/octet-stream"


class SourceUpdate(BaseModel):
    """Payload for renaming a source or toggling its inclusion in chat retrieval."""

    name: str | None = Field(default=None, min_length=1, max_length=255)
    included: bool | None = None


class SourceOut(BaseModel):
    """Source representation returned by the API."""

    id: str
    desk_id: str
    user_id: str
    type: str  # file or link
    name: str
    url: str = ""
    mime: str = ""
    size: int = 0
    file_hash: str = ""
    storage_key: str = ""
    status: str = "uploaded"
    pages: int = 0
    error: str = ""
    version: int = 1
    included: bool = True
    created_at: datetime


class SourceUploadResponse(BaseModel):
    """Returned by source upload/link routes (F2: API returns job id)."""

    source: SourceOut
    job_id: str


def source_doc_to_out(doc: dict[str, Any]) -> SourceOut:
    """Convert a MongoDB source document to SourceOut."""
    return SourceOut(
        id=str(doc["_id"]),
        desk_id=doc["desk_id"],
        user_id=doc["user_id"],
        type=doc.get("type", "file"),
        name=doc.get("name", ""),
        url=doc.get("url", ""),
        mime=doc.get("mime", ""),
        size=doc.get("size", 0),
        file_hash=doc.get("file_hash", ""),
        storage_key=doc.get("storage_key", ""),
        status=doc.get("status", "uploaded"),
        pages=doc.get("pages", 0),
        error=doc.get("error", ""),
        version=doc.get("version", 1),
        included=bool(doc.get("included", True)),
        created_at=doc.get("created_at", datetime.now(timezone.utc)),
    )
