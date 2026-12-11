from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel
from pymongo import DESCENDING, ReturnDocument

from app.auth import AuthenticatedUser, get_current_user
from app.config import get_settings
from app.db import get_db
from app.deps import get_owned_desk
from app.jobs.mongo_runner import MongoJobRunner
from app.models.desk import DeskCreate, DeskOut, DeskUpdate, desk_doc_to_out
from app.models.job import JobOut, job_doc_to_out
from app.services.ingestion.pipeline import delete_desk_cascade
from app.stores.file_store import FileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore

router = APIRouter(prefix="/desks", tags=["desks"])


class ReembedRequest(BaseModel):
    """Payload to switch a Desk between online and offline embeddings (F4)."""

    mode: str  # online | offline


@router.get("", response_model=list[DeskOut])
async def list_desks(
    q: str = Query(default="", max_length=100),
    category: str = Query(default="", max_length=60),
    archived: bool = Query(default=False),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[DeskOut]:
    """List Desks owned by the authenticated user with optional search and category filter."""
    filt: dict[str, Any] = {"user_id": user.uid, "archived": archived}
    if q.strip():
        filt["title"] = {"$regex": q.strip(), "$options": "i"}
    if category.strip():
        filt["category"] = category.strip()

    cursor = db.desks.find(filt).sort("updated_at", DESCENDING)
    docs = await cursor.to_list(length=200)
    return [desk_doc_to_out(d) for d in docs]


@router.post("", response_model=DeskOut, status_code=status.HTTP_201_CREATED)
async def create_desk(
    payload: DeskCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> DeskOut:
    """Create a new Desk owned by the authenticated user."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    embed_key = (
        f"local:{settings.local_embed_model}:{settings.local_embed_dims}"
        if payload.embed_mode == "offline"
        else settings.embed_key
    )
    doc: dict[str, Any] = {
        "user_id": user.uid,
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "emoji": payload.emoji.strip() or "📘",
        "category": payload.category.strip(),
        "color": payload.color,
        "embed_key": embed_key,
        "source_count": 0,
        "archived": False,
        "created_at": now,
        "updated_at": now,
    }
    res = await db.desks.insert_one(doc)
    doc["_id"] = res.inserted_id
    return desk_doc_to_out(doc)


@router.get("/{desk_id}", response_model=DeskOut)
async def get_desk(
    desk: dict[str, Any] = Depends(get_owned_desk),
) -> DeskOut:
    """Return a single Desk owned by the current user (F3)."""
    return desk_doc_to_out(desk)


@router.patch("/{desk_id}", response_model=DeskOut)
async def update_desk(
    payload: DeskUpdate,
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> DeskOut:
    """Update a Desk owned by the current user (F3)."""
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    if "title" in updates:
        updates["title"] = updates["title"].strip()
    if "description" in updates:
        updates["description"] = updates["description"].strip()
    if "emoji" in updates:
        updates["emoji"] = updates["emoji"].strip() or "📘"
    if "category" in updates:
        updates["category"] = updates["category"].strip()
    updates["updated_at"] = datetime.now(timezone.utc)

    updated = await db.desks.find_one_and_update(
        {"_id": desk["_id"], "user_id": user.uid},
        {"$set": updates},
        return_document=ReturnDocument.AFTER,
    )
    return desk_doc_to_out(updated)  # type: ignore[arg-type]


@router.delete("/{desk_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_desk(
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    file_store: FileStore = Depends(get_file_store),
) -> None:
    """Delete a Desk and cascade to all sources, files, chunks, outline, jobs, messages, and studio items (F11)."""
    await delete_desk_cascade(
        db=db,
        file_store=file_store,
        vector_store=AtlasVectorStore(db),
        user_id=user.uid,
        desk_id=str(desk["_id"]),
    )


@router.post("/{desk_id}/reembed", response_model=JobOut, status_code=status.HTTP_202_ACCEPTED)
async def reembed_desk(
    payload: ReembedRequest,
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> JobOut:
    """Switch a Desk's embed_key (online/offline) and queue a re-embed job (F4, F8)."""
    if payload.mode not in {"online", "offline"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="mode must be 'online' or 'offline'")

    settings = get_settings()
    old_key = desk.get("embed_key") or settings.embed_key
    local_model = settings.local_embed_model or "BAAI/bge-small-en-v1.5"
    new_key = (
        f"local:{local_model}:{settings.local_embed_dims}"
        if payload.mode == "offline"
        else settings.embed_key
    )
    # Reuse any already-active reembed job for this Desk so repeated clicks don't stack workers.
    active_job = await db.jobs.find_one(
        {
            "desk_id": str(desk["_id"]),
            "user_id": user.uid,
            "kind": "reembed",
            "status": {"$in": ["queued", "running"]},
        }
    )
    if active_job is not None:
        return job_doc_to_out(active_job)

    from app.stores.vector_store import chunk_collection_name

    old_col = db[chunk_collection_name(old_key)]
    existing_chunks = await old_col.count_documents({"user_id": user.uid, "desk_id": str(desk["_id"])})
    runner = MongoJobRunner(db)
    if existing_chunks == 0:
        now = datetime.now(timezone.utc)
        await db.desks.update_one(
            {"_id": desk["_id"], "user_id": user.uid},
            {"$set": {"embed_key": new_key, "updated_at": now}},
        )
        job = await runner.enqueue(
            user_id=user.uid,
            desk_id=str(desk["_id"]),
            kind="reembed",
            params={"old_embed_key": old_key, "new_embed_key": new_key},
        )
        await runner.complete(job["_id"], result_ref=new_key)
        completed_job = await db.jobs.find_one({"_id": job["_id"]})
        return job_doc_to_out(completed_job or job)

    job = await runner.enqueue(
        user_id=user.uid,
        desk_id=str(desk["_id"]),
        kind="reembed",
        params={"old_embed_key": old_key, "new_embed_key": new_key},
    )
    return job_doc_to_out(job)
