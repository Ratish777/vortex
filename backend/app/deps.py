from typing import Any

from bson import ObjectId
from fastapi import Depends, HTTPException, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db


def parse_object_id(raw_id: str) -> ObjectId:
    """Convert a string ID to ObjectId, raising 404 on invalid format."""
    if not ObjectId.is_valid(raw_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Desk not found")
    return ObjectId(raw_id)


async def get_owned_desk(
    desk_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any]:
    """Enforce F3 ownership: return Desk only if it belongs to the current user."""
    oid = parse_object_id(desk_id)
    desk = await db.desks.find_one({"_id": oid, "user_id": user.uid})
    if not desk:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Desk not found")
    return desk
