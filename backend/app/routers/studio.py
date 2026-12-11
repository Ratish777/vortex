from datetime import datetime, timezone
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Response, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.deps import get_owned_desk, parse_object_id
from app.jobs.mongo_runner import MongoJobRunner
from app.models.studio import (
    StudioGenerateRequest,
    StudioGenerateResponse,
    StudioItemOut,
    StudioProgressRequest,
    studio_doc_to_out,
)
from app.services.studio.generators import ALL_STUDIO_TOOLS, compute_source_set_hash
from app.stores.file_store import FileStore, get_file_store

router = APIRouter(tags=["studio"])


def _resolve_scope_label(
    outline_doc: dict[str, Any] | None,
    chapter_id: str,
    topic_id: str,
    explicit_label: str,
) -> str:
    if explicit_label.strip():
        return explicit_label.strip()
    if not chapter_id and not topic_id:
        return "All Sources"
    for ch in (outline_doc or {}).get("tree", []):
        if ch.get("id") == chapter_id:
            if topic_id:
                for tp in ch.get("topics", []):
                    if tp.get("id") == topic_id:
                        return f"{ch.get('title', 'Chapter')} > {tp.get('title', 'Topic')}"
            return ch.get("title", "Chapter")
    return "Selected Scope"


@router.post(
    "/desks/{desk_id}/studio/{tool}",
    response_model=StudioGenerateResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def create_studio_item(
    tool: str,
    payload: StudioGenerateRequest,
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> StudioGenerateResponse:
    """Queue a Studio generation job (F8) for an owned Desk."""
    if tool not in ALL_STUDIO_TOOLS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Unknown Studio tool '{tool}'")

    desk_id = str(desk["_id"])
    outline_doc = await db.outline.find_one({"desk_id": desk_id})
    label = _resolve_scope_label(outline_doc, payload.chapter_id, payload.topic_id, payload.label)
    source_set_hash = await compute_source_set_hash(db, user.uid, desk_id)

    now = datetime.now(timezone.utc)
    item_doc: dict[str, Any] = {
        "desk_id": desk_id,
        "user_id": user.uid,
        "tool": tool,
        "scope": {
            "chapter_id": payload.chapter_id,
            "topic_id": payload.topic_id,
            "label": label,
        },
        "content": {},
        "attempts": [],
        "audio_key": "",
        "source_set_hash": source_set_hash,
        "model": "",
        "stale": False,
        "status": "generating",
        "error": "",
        "created_at": now,
    }
    res = await db.studio_items.insert_one(item_doc)
    item_doc["_id"] = res.inserted_id

    runner = MongoJobRunner(db)
    job = await runner.enqueue(
        user_id=user.uid,
        desk_id=desk_id,
        kind="audio" if tool == "audio" else "studio",
        params={"item_id": str(res.inserted_id), "tool": tool, "count": payload.count},
    )
    return StudioGenerateResponse(item=studio_doc_to_out(item_doc), job_id=str(job["_id"]))


@router.get("/desks/{desk_id}/studio", response_model=list[StudioItemOut])
async def list_studio_items(
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[StudioItemOut]:
    """List saved Studio items for an owned Desk with live stale detection (F3, F11)."""
    desk_id = str(desk["_id"])
    current_hash = await compute_source_set_hash(db, user.uid, desk_id)
    docs = await db.studio_items.find({"desk_id": desk_id, "user_id": user.uid}).to_list(length=200)
    docs.sort(key=lambda d: d.get("created_at", datetime.now(timezone.utc)), reverse=True)

    out: list[StudioItemOut] = []
    for d in docs:
        if d.get("status") == "ready" and d.get("source_set_hash") != current_hash:
            d["stale"] = True
        out.append(studio_doc_to_out(d))
    return out


@router.get("/studio/{item_id}", response_model=StudioItemOut)
async def get_studio_item(
    item_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> StudioItemOut:
    """Return a single Studio item owned by the current user (F3)."""
    oid = parse_object_id(item_id)
    doc = await db.studio_items.find_one({"_id": oid, "user_id": user.uid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Studio item not found")
    current_hash = await compute_source_set_hash(db, user.uid, doc["desk_id"])
    if doc.get("status") == "ready" and doc.get("source_set_hash") != current_hash:
        doc["stale"] = True
    return studio_doc_to_out(doc)


@router.post("/studio/{item_id}/regenerate", response_model=StudioGenerateResponse, status_code=status.HTTP_202_ACCEPTED)
async def regenerate_studio_item(
    item_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> StudioGenerateResponse:
    """Regenerate a stale or existing Studio item (F8, F11)."""
    oid = parse_object_id(item_id)
    doc = await db.studio_items.find_one({"_id": oid, "user_id": user.uid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Studio item not found")

    await db.studio_items.update_one(
        {"_id": oid, "user_id": user.uid},
        {"$set": {"status": "generating", "error": ""}},
    )
    doc["status"] = "generating"
    doc["error"] = ""

    runner = MongoJobRunner(db)
    job = await runner.enqueue(
        user_id=user.uid,
        desk_id=doc["desk_id"],
        kind="audio" if doc["tool"] == "audio" else "studio",
        params={"item_id": item_id, "tool": doc["tool"], "count": 10},
    )
    return StudioGenerateResponse(item=studio_doc_to_out(doc), job_id=str(job["_id"]))


@router.post("/studio/{item_id}/progress", response_model=StudioItemOut)
async def save_studio_progress(
    item_id: str,
    payload: StudioProgressRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> StudioItemOut:
    """Persist SM-2 flash card review state or quiz attempt history."""
    oid = parse_object_id(item_id)
    doc = await db.studio_items.find_one({"_id": oid, "user_id": user.uid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Studio item not found")

    updates: dict[str, Any] = {}
    if payload.cards is not None:
        content = dict(doc.get("content") or {})
        content["cards"] = [c.model_dump() for c in payload.cards]
        updates["content"] = content
        doc["content"] = content
    if payload.quiz_attempt is not None:
        attempts = list(doc.get("attempts") or [])
        attempts.append({**payload.quiz_attempt, "saved_at": datetime.now(timezone.utc).isoformat()})
        updates["attempts"] = attempts
        doc["attempts"] = attempts

    if updates:
        await db.studio_items.update_one({"_id": oid, "user_id": user.uid}, {"$set": updates})
    return studio_doc_to_out(doc)


@router.get("/studio/{item_id}/audio")
async def get_studio_audio(
    item_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    file_store: FileStore = Depends(get_file_store),
) -> Response:
    """Stream synthesized Audio Overview file owned by the current user (F1, F3)."""
    oid = parse_object_id(item_id)
    doc = await db.studio_items.find_one({"_id": oid, "user_id": user.uid})
    if not doc or not doc.get("audio_key"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio not found")

    audio_key = str(doc["audio_key"])
    try:
        data = await file_store.open(audio_key)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file missing") from exc
    media_type = "audio/mpeg" if audio_key.endswith(".mp3") else "audio/wav"
    return Response(content=data, media_type=media_type)


@router.delete("/studio/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_studio_item(
    item_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    file_store: FileStore = Depends(get_file_store),
) -> Response:
    """Delete an owned Studio item, its stored audio asset, and matching studio jobs (F3, F11)."""
    oid = parse_object_id(item_id)
    doc = await db.studio_items.find_one({"_id": oid, "user_id": user.uid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Studio item not found")

    if doc.get("audio_key"):
        await file_store.delete(str(doc["audio_key"]))
    await db.jobs.delete_many({"user_id": user.uid, "desk_id": doc.get("desk_id", ""), "params.item_id": item_id})
    await db.studio_items.delete_one({"_id": oid, "user_id": user.uid})
    return Response(status_code=status.HTTP_204_NO_CONTENT)
