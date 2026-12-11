from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING

from app.config import get_settings

_client: AsyncIOMotorClient | None = None


def get_mongo_client() -> AsyncIOMotorClient:
    """Return a singleton Motor client."""
    global _client
    if _client is None:
        settings = get_settings()
        if not settings.mongodb_uri:
            raise RuntimeError("MONGODB_URI is not configured")
        _client = AsyncIOMotorClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=3000,
            connectTimeoutMS=3000,
            socketTimeoutMS=5000,
        )
    return _client


def get_db() -> AsyncIOMotorDatabase:
    """FastAPI dependency returning the configured MongoDB database."""
    settings = get_settings()
    return get_mongo_client()[settings.mongodb_db]


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    """Create core collection indexes for users, desks, sources, jobs, and caches."""
    await db.users.create_index([("firebase_uid", ASCENDING)], unique=True)
    await db.desks.create_index([("user_id", ASCENDING), ("updated_at", ASCENDING)])
    await db.desks.create_index([("user_id", ASCENDING), ("archived", ASCENDING)])
    await db.sources.create_index([("user_id", ASCENDING), ("desk_id", ASCENDING)])
    await db.sources.create_index([("file_hash", ASCENDING)])
    await db.jobs.create_index([("status", ASCENDING), ("locked_until", ASCENDING), ("created_at", ASCENDING)])
    await db.jobs.create_index([("user_id", ASCENDING), ("desk_id", ASCENDING), ("status", ASCENDING)])
    await db.outline.create_index([("desk_id", ASCENDING)], unique=True)
    await db.studio_items.create_index([("user_id", ASCENDING), ("desk_id", ASCENDING)])
