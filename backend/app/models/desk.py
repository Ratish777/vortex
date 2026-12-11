from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


class DeskCreate(BaseModel):
    """Payload for creating a new Desk."""

    title: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=500)
    emoji: str = Field(default="📘", max_length=16)
    category: str = Field(default="", max_length=60)
    color: str = Field(default="#1A73E8", max_length=20)
    embed_mode: str = Field(default="online")  # online | offline


class DeskUpdate(BaseModel):
    """Payload for updating an existing Desk."""

    title: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    emoji: str | None = Field(default=None, max_length=16)
    category: str | None = Field(default=None, max_length=60)
    color: str | None = Field(default=None, max_length=20)
    archived: bool | None = None


class DeskOut(BaseModel):
    """Desk representation returned by the API."""

    id: str
    user_id: str
    title: str
    description: str = ""
    emoji: str = "📘"
    category: str = ""
    color: str = "#1A73E8"
    embed_key: str = ""
    source_count: int = 0
    archived: bool = False
    created_at: datetime
    updated_at: datetime


def desk_doc_to_out(doc: dict[str, Any]) -> DeskOut:
    """Convert a MongoDB desk document to DeskOut."""
    return DeskOut(
        id=str(doc["_id"]),
        user_id=doc["user_id"],
        title=doc["title"],
        description=doc.get("description", ""),
        emoji=doc.get("emoji") or "📘",
        category=doc.get("category", ""),
        color=doc.get("color", "#1A73E8"),
        embed_key=doc.get("embed_key", ""),
        source_count=doc.get("source_count", 0),
        archived=doc.get("archived", False),
        created_at=doc.get("created_at", datetime.now(timezone.utc)),
        updated_at=doc.get("updated_at", datetime.now(timezone.utc)),
    )
