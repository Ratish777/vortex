from datetime import datetime, timezone
import json
from typing import Any

from bson import json_util
from fastapi import APIRouter, Depends, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.auth import AuthenticatedUser, _ensure_firebase_app, get_current_user
from app.db import get_db
from app.models.user import UserProfile, UserSettings, UserUpdate, user_doc_to_profile
from app.services.ingestion.pipeline import delete_desk_cascade
from app.stores.file_store import FileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore

router = APIRouter(tags=["auth"])


async def get_or_create_user_doc(
    user: AuthenticatedUser, db: AsyncIOMotorDatabase
) -> dict[str, Any]:
    """Fetch the user document by firebase_uid, creating it on first sign-in."""
    existing = await db.users.find_one({"firebase_uid": user.uid})
    if existing:
        return existing

    doc = {
        "firebase_uid": user.uid,
        "name": user.name or "",
        "email": user.email or "",
        "age": None,
        "college": "",
        "course": "",
        "year_semester": "",
        "language": "English",
        "avatar_data_url": "",
        "settings": UserSettings().model_dump(),
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.users.insert_one(doc)
    doc["_id"] = res.inserted_id
    return doc


@router.post("/auth/verify", response_model=UserProfile)
async def verify_auth(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> UserProfile:
    """Verify Firebase token and upsert the user record in MongoDB."""
    doc = await get_or_create_user_doc(user, db)
    return user_doc_to_profile(doc)


@router.get("/me", response_model=UserProfile)
async def get_me(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> UserProfile:
    """Return the authenticated user's profile."""
    doc = await get_or_create_user_doc(user, db)
    return user_doc_to_profile(doc)


@router.patch("/me", response_model=UserProfile)
async def update_me(
    payload: UserUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> UserProfile:
    """Update editable profile details for the authenticated user."""
    await get_or_create_user_doc(user, db)
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not updates:
        doc = await db.users.find_one({"firebase_uid": user.uid})
        return user_doc_to_profile(doc)  # type: ignore[arg-type]

    updated = await db.users.find_one_and_update(
        {"firebase_uid": user.uid},
        {"$set": updates},
        return_document=ReturnDocument.AFTER,
    )
    return user_doc_to_profile(updated)  # type: ignore[arg-type]


@router.get("/me/export")
async def export_my_data(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any]:
    """Export all user-owned data as portable JSON (F15)."""
    user_doc = await db.users.find_one({"firebase_uid": user.uid})
    desks = await db.desks.find({"user_id": user.uid}).to_list(length=500)
    sources = await db.sources.find({"user_id": user.uid}).to_list(length=2000)
    messages = await db.messages.find({"user_id": user.uid}).to_list(length=5000)
    studio_items = await db.studio_items.find({"user_id": user.uid}).to_list(length=2000)
    outlines = []
    for d in desks:
        ol = await db.outline.find_one({"desk_id": str(d["_id"])})
        if ol:
            outlines.append(ol)

    return json.loads(
        json_util.dumps(
            {
                "exported_at": datetime.now(timezone.utc).isoformat(),
                "user": user_doc,
                "desks": desks,
                "sources": sources,
                "outlines": outlines,
                "messages": messages,
                "studio_items": studio_items,
            }
        )
    )


@router.post("/me/revoke-sessions", status_code=status.HTTP_200_OK)
async def revoke_all_sessions(
    user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Revoke all Firebase refresh tokens so active devices must sign in again."""
    try:
        from firebase_admin import auth as firebase_auth

        app = _ensure_firebase_app()
        if app is None:
            return {
                "revoked": False,
                "detail": "Firebase Admin credentials are not configured on this server.",
            }
        firebase_auth.revoke_refresh_tokens(user.uid)
        return {"revoked": True, "detail": "All active refresh tokens have been revoked."}
    except Exception as exc:
        return {"revoked": False, "detail": str(exc)}


@router.delete("/me/data", status_code=status.HTTP_200_OK)
async def delete_my_data(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    file_store: FileStore = Depends(get_file_store),
) -> dict[str, Any]:
    """Delete all user Desks, files, chunks, messages, studio items, and profile (F11, F15)."""
    desks = await db.desks.find({"user_id": user.uid}).to_list(length=1000)
    vector_store = AtlasVectorStore(db)
    for d in desks:
        await delete_desk_cascade(
            db=db,
            file_store=file_store,
            vector_store=vector_store,
            user_id=user.uid,
            desk_id=str(d["_id"]),
        )
    await db.messages.delete_many({"user_id": user.uid})
    await db.studio_items.delete_many({"user_id": user.uid})
    await db.jobs.delete_many({"user_id": user.uid})
    await db.sources.delete_many({"user_id": user.uid})
    await db.users.delete_one({"firebase_uid": user.uid})
    return {"deleted": True, "desks_removed": len(desks)}
