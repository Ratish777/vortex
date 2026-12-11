from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


class CitationOut(BaseModel):
    """Citation reference pointing back to a source chunk and page."""

    index: int = 1
    chunk_id: str
    source_id: str
    source_name: str = ""
    page: int = 1
    chapter: str = ""
    excerpt: str = ""


class ChatRequest(BaseModel):
    """Payload for POST /desks/{id}/chat."""

    message: str = Field(min_length=1, max_length=4000)
    chapter_id: str | None = None
    topic_id: str | None = None
    mode: str = Field(default="normal", max_length=32)
    stream: bool = True


class MessageOut(BaseModel):
    """Stored chat message returned by the API."""

    id: str
    desk_id: str
    user_id: str
    role: str  # user | assistant
    content: str
    citations: list[CitationOut] = Field(default_factory=list)
    provider_used: str = ""
    archived: bool = False
    created_at: datetime


class ChatResponse(BaseModel):
    """Non-streaming JSON response (F9 fallback)."""

    user_message: MessageOut
    assistant_message: MessageOut


def message_doc_to_out(doc: dict[str, Any]) -> MessageOut:
    """Convert a MongoDB message document to MessageOut."""
    return MessageOut(
        id=str(doc["_id"]),
        desk_id=doc["desk_id"],
        user_id=doc["user_id"],
        role=doc.get("role", "assistant"),
        content=doc.get("content", ""),
        citations=[CitationOut(**c) for c in doc.get("citations", [])],
        provider_used=doc.get("provider_used", ""),
        archived=bool(doc.get("archived", False)),
        created_at=doc.get("created_at", datetime.now(timezone.utc)),
    )
