from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


class UserSettings(BaseModel):
    """User preferences stored on the user document."""

    appearance: str = "system"
    notifications: bool = True
    voice: str = "default"
    local_only: bool = False
    privacy_accepted: bool = False
    tools: dict[str, str] = Field(default_factory=dict)


class UserProfile(BaseModel):
    """Public user profile returned by /auth/verify and /me."""

    id: str
    firebase_uid: str
    name: str = ""
    email: str = ""
    age: int | None = None
    college: str = ""
    course: str = ""
    settings: UserSettings = Field(default_factory=UserSettings)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class UserUpdate(BaseModel):
    """Fields a user may update via PATCH /me."""

    name: str | None = None
    age: int | None = Field(default=None, ge=10, le=120)
    college: str | None = None
    course: str | None = None


class SettingsUpdate(BaseModel):
    """Fields a user may update via PATCH /settings."""

    appearance: str | None = None
    notifications: bool | None = None
    voice: str | None = None
    local_only: bool | None = None
    privacy_accepted: bool | None = None
    tools: dict[str, str] | None = None


def user_doc_to_profile(doc: dict[str, Any]) -> UserProfile:
    """Convert a MongoDB user document to UserProfile."""
    return UserProfile(
        id=str(doc["_id"]),
        firebase_uid=doc["firebase_uid"],
        name=doc.get("name", ""),
        email=doc.get("email", ""),
        age=doc.get("age"),
        college=doc.get("college", ""),
        course=doc.get("course", ""),
        settings=UserSettings(**(doc.get("settings") or {})),
        created_at=doc.get("created_at", datetime.now(timezone.utc)),
    )
