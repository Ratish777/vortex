from dataclasses import asdict
from typing import Any

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel
from pymongo import ReturnDocument

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.models.user import SettingsUpdate, UserSettings
from app.providers.registry import get_tools_catalog, test_provider_health
from app.routers.auth import get_or_create_user_doc

router = APIRouter(tags=["settings"])


class ProviderTestRequest(BaseModel):
    """Payload for testing a provider's live health check."""

    provider: str


@router.get("/settings", response_model=UserSettings)
async def get_settings_route(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> UserSettings:
    """Return user app settings."""
    doc = await get_or_create_user_doc(user, db)
    return UserSettings(**(doc.get("settings") or {}))


@router.patch("/settings", response_model=UserSettings)
async def update_settings_route(
    payload: SettingsUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> UserSettings:
    """Update user app settings."""
    await get_or_create_user_doc(user, db)
    updates = {
        f"settings.{k}": v
        for k, v in payload.model_dump().items()
        if v is not None
    }
    if not updates:
        doc = await db.users.find_one({"firebase_uid": user.uid})
        return UserSettings(**((doc or {}).get("settings") or {}))

    updated = await db.users.find_one_and_update(
        {"firebase_uid": user.uid},
        {"$set": updates},
        return_document=ReturnDocument.AFTER,
    )
    return UserSettings(**((updated or {}).get("settings") or {}))


@router.get("/settings/tools")
async def get_tools_route(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any]:
    """Return available providers per stage with online/offline badges."""
    doc = await get_or_create_user_doc(user, db)
    return await get_tools_catalog(doc.get("settings") or {})


@router.post("/settings/tools/test")
async def test_tool_route(
    payload: ProviderTestRequest,
    _user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Run a live health check on a selected provider."""
    res = await test_provider_health(payload.provider)
    return asdict(res)


@router.get("/storage/usage")
async def storage_usage(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any]:
    """Return user's uploaded file bytes, counts, and per-Desk breakdown."""
    desks = await db.desks.find({"user_id": user.uid}).to_list(length=500)
    sources = await db.sources.find({"user_id": user.uid}).to_list(length=2000)
    studio_items = await db.studio_items.find({"user_id": user.uid}).to_list(length=2000)
    messages = await db.messages.find({"user_id": user.uid}).to_list(length=5000)

    desk_stats: dict[str, dict[str, Any]] = {}
    for d in desks:
        did = str(d["_id"])
        desk_stats[did] = {
            "desk_id": did,
            "title": d.get("title", "Desk"),
            "emoji": d.get("emoji", "📘"),
            "files_bytes": 0,
            "audio_bytes": 0,
            "source_count": 0,
            "studio_count": 0,
            "message_count": 0,
        }

    for s in sources:
        did = s.get("desk_id", "")
        sz = int(s.get("size", 0))
        if did in desk_stats:
            desk_stats[did]["files_bytes"] += sz
            desk_stats[did]["source_count"] += 1

    for st in studio_items:
        did = st.get("desk_id", "")
        if did in desk_stats:
            desk_stats[did]["studio_count"] += 1
            if st.get("audio_key"):
                desk_stats[did]["audio_bytes"] += 120000

    for m in messages:
        did = m.get("desk_id", "")
        if did in desk_stats:
            desk_stats[did]["message_count"] += 1

    bytes_used = sum(int(s.get("size", 0)) for s in sources)
    return {
        "bytes_used": bytes_used,
        "desk_count": len(desks),
        "source_count": len(sources),
        "studio_count": len(studio_items),
        "message_count": len(messages),
        "desks": list(desk_stats.values()),
    }


@router.delete("/history")
async def delete_history(
    desk_id: str | None = None,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, int]:
    """Clear chat messages for the authenticated user (optionally scoped to one Desk)."""
    filt: dict[str, Any] = {"user_id": user.uid}
    if desk_id:
        filt["desk_id"] = desk_id
    res = await db.messages.delete_many(filt)
    return {"deleted_messages": int(getattr(res, "deleted_count", 0))}
