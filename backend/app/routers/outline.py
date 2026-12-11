from typing import Any

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.deps import get_owned_desk
from app.models.outline import OutlineOut, OutlineUpdate, outline_doc_to_out

router = APIRouter(tags=["outline"])


@router.get("/desks/{desk_id}/outline", response_model=OutlineOut)
async def get_outline(
    desk: dict[str, Any] = Depends(get_owned_desk),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> OutlineOut:
    """Return the chapter > topic outline for an owned Desk (F12)."""
    desk_id = str(desk["_id"])
    doc = await db.outline.find_one({"desk_id": desk_id})
    return outline_doc_to_out(desk_id, doc)


@router.patch("/desks/{desk_id}/outline", response_model=OutlineOut)
async def update_outline(
    payload: OutlineUpdate,
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> OutlineOut:
    """Save student edits to the Desk outline (F12)."""
    desk_id = str(desk["_id"])
    tree = [ch.model_dump() for ch in payload.tree]
    existing = await db.outline.find_one({"desk_id": desk_id})
    if existing:
        await db.outline.update_one({"desk_id": desk_id}, {"$set": {"tree": tree, "edited": True}})
    else:
        await db.outline.insert_one({"desk_id": desk_id, "tree": tree, "edited": True})
    return OutlineOut(desk_id=desk_id, tree=payload.tree, edited=True)
