from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


class UserSettings(BaseModel):
    """User preferences stored on the user document (versioned for backward compatibility)."""

    schema_version: int = 2

    # Appearance
    appearance: str = "system"
    accent_preset: str = "indigo"
    font_size: str = "medium"
    density: str = "comfortable"
    default_view: str = "tile"
    chat_width: str = "standard"
    reduce_motion: bool = False

    # Notifications
    notifications: bool = True
    reminder_time: str = "19:00"
    reminder_days: list[str] = Field(default_factory=lambda: ["Mon", "Wed", "Fri"])
    cards_due_alerts: bool = True
    job_finished_alerts: bool = True
    quiet_hours_start: str = "22:00"
    quiet_hours_end: str = "07:00"

    # Voice
    voice: str = "default"
    voice_speed: float = Field(default=1.0, ge=0.5, le=2.0)
    auto_read: bool = False
    mic_language: str = "en-US"
    talk_mode: str = "tap"
    stt_engine: str = "whisper"

    # Study preferences (custom_instructions treated strictly as user preference text, F7)
    default_chat_mode: str = "normal"
    answer_style: str = "detailed"
    explanation_level: str = "college"
    exam_marks: int = 5
    response_language: str = "English"
    custom_instructions: str = Field(default="", max_length=1500)
    flashcard_daily_limit: int = Field(default=20, ge=5, le=100)
    default_quiz_length: int = Field(default=5, ge=3, le=25)
    default_quiz_difficulty: str = "medium"

    # Tools & AI providers
    local_only: bool = False
    privacy_accepted: bool = False
    tools: dict[str, str] = Field(default_factory=dict)
    failover_order: list[str] = Field(default_factory=lambda: ["gemini", "openrouter", "ollama"])


class UserProfile(BaseModel):
    """Public user profile returned by /auth/verify and /me."""

    id: str
    firebase_uid: str
    name: str = ""
    email: str = ""
    age: int | None = None
    college: str = ""
    course: str = ""
    year_semester: str = ""
    language: str = "English"
    avatar_data_url: str = ""
    settings: UserSettings = Field(default_factory=UserSettings)
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class UserUpdate(BaseModel):
    """Fields a user may update via PATCH /me."""

    name: str | None = None
    age: int | None = Field(default=None, ge=10, le=120)
    college: str | None = None
    course: str | None = None
    year_semester: str | None = Field(default=None, max_length=80)
    language: str | None = Field(default=None, max_length=40)
    avatar_data_url: str | None = Field(default=None, max_length=150000)


class SettingsUpdate(BaseModel):
    """Fields a user may update via PATCH /settings."""

    schema_version: int | None = None
    appearance: str | None = None
    accent_preset: str | None = None
    font_size: str | None = None
    density: str | None = None
    default_view: str | None = None
    chat_width: str | None = None
    reduce_motion: bool | None = None
    notifications: bool | None = None
    reminder_time: str | None = Field(default=None, max_length=16)
    reminder_days: list[str] | None = None
    cards_due_alerts: bool | None = None
    job_finished_alerts: bool | None = None
    quiet_hours_start: str | None = Field(default=None, max_length=16)
    quiet_hours_end: str | None = Field(default=None, max_length=16)
    voice: str | None = None
    voice_speed: float | None = Field(default=None, ge=0.5, le=2.0)
    auto_read: bool | None = None
    mic_language: str | None = Field(default=None, max_length=24)
    talk_mode: str | None = None
    stt_engine: str | None = None
    default_chat_mode: str | None = None
    answer_style: str | None = None
    explanation_level: str | None = None
    exam_marks: int | None = None
    response_language: str | None = Field(default=None, max_length=40)
    custom_instructions: str | None = Field(default=None, max_length=1500)
    flashcard_daily_limit: int | None = Field(default=None, ge=5, le=100)
    default_quiz_length: int | None = Field(default=None, ge=3, le=25)
    default_quiz_difficulty: str | None = None
    local_only: bool | None = None
    privacy_accepted: bool | None = None
    tools: dict[str, str] | None = None
    failover_order: list[str] | None = None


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
        year_semester=doc.get("year_semester", ""),
        language=doc.get("language", "English"),
        avatar_data_url=doc.get("avatar_data_url", ""),
        settings=UserSettings(**(doc.get("settings") or {})),
        created_at=doc.get("created_at", datetime.now(timezone.utc)),
    )
