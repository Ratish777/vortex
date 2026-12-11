from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.deps import get_owned_desk, parse_object_id
from app.models.message import ChatRequest, ChatResponse, MessageOut, message_doc_to_out
from app.services.chat import run_chat_sync, stream_chat_sse
from app.services.limiter import get_limiter
from app.services.retrieval import QueryEmbedder
from app.services.studio.audio import transcribe_audio_clip
from app.stores.vector_store import AtlasVectorStore

router = APIRouter(tags=["chat"])


def get_query_embedder() -> QueryEmbedder | None:
    """Dependency hook allowing test injection of query embedders."""
    return None


def get_chat_llm() -> Any:
    """Dependency hook allowing test injection of chat LLMs."""
    return None


@router.post("/desks/{desk_id}/chat", response_model=None)
async def chat_with_desk(
    payload: ChatRequest,
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    query_embedder: QueryEmbedder | None = Depends(get_query_embedder),
    llm_client: Any = Depends(get_chat_llm),
):
    """
    Grounded RAG chat endpoint with per-user rate limiting (F5).
    Streams SSE tokens + citations by default, or returns JSON when stream=false (F9).
    """
    limiter = get_limiter()
    await limiter.bucket_for(f"user:{user.uid}", rate=5.0, capacity=20.0).acquire(wait_timeout=0.05)

    vector_store = AtlasVectorStore(db)
    if not payload.stream:
        user_msg, assistant_msg = await run_chat_sync(
            db=db,
            vector_store=vector_store,
            user_id=user.uid,
            desk=desk,
            question=payload.message,
            chapter_id=payload.chapter_id,
            topic_id=payload.topic_id,
            mode=payload.mode,
            query_embedder=query_embedder,
            llm_client=llm_client,
        )
        return ChatResponse(
            user_message=message_doc_to_out(user_msg),
            assistant_message=message_doc_to_out(assistant_msg),
        )

    return StreamingResponse(
        stream_chat_sse(
            db=db,
            vector_store=vector_store,
            user_id=user.uid,
            desk=desk,
            question=payload.message,
            chapter_id=payload.chapter_id,
            topic_id=payload.topic_id,
            mode=payload.mode,
            query_embedder=query_embedder,
            llm_client=llm_client,
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get("/desks/{desk_id}/messages", response_model=list[MessageOut])
async def list_messages(
    archived: bool = Query(default=False),
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[MessageOut]:
    """List chat messages for an owned Desk (F3)."""
    docs = await db.messages.find(
        {"desk_id": str(desk["_id"]), "user_id": user.uid, "archived": archived}
    ).to_list(length=500)
    docs.sort(key=lambda d: d.get("created_at", datetime.now(timezone.utc)))
    return [message_doc_to_out(d) for d in docs]


@router.get("/messages/archived", response_model=list[MessageOut])
async def list_archived_messages(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[MessageOut]:
    """List all archived messages owned by the current user for Settings > Archived chats."""
    docs = await db.messages.find({"user_id": user.uid, "archived": True}).to_list(length=200)
    docs.sort(key=lambda d: d.get("created_at", datetime.now(timezone.utc)), reverse=True)
    return [message_doc_to_out(d) for d in docs]


@router.post("/messages/restore-all")
async def restore_all_archived_messages(
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, int]:
    """Restore all archived chat messages for the authenticated user."""
    pending = await db.messages.count_documents({"user_id": user.uid, "archived": True})
    res = await db.messages.update_many(
        {"user_id": user.uid, "archived": True},
        {"$set": {"archived": False}},
    )
    return {"restored": int(getattr(res, "modified_count", pending))}


@router.post("/messages/{message_id}/archive", response_model=MessageOut)
async def archive_message(
    message_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> MessageOut:
    """Archive a chat message owned by the current user (F3)."""
    oid = parse_object_id(message_id)
    updated = await db.messages.find_one_and_update(
        {"_id": oid, "user_id": user.uid},
        {"$set": {"archived": True}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found")
    return message_doc_to_out(updated)


@router.post("/messages/{message_id}/restore", response_model=MessageOut)
async def restore_message(
    message_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> MessageOut:
    """Restore an archived chat message owned by the current user (F3)."""
    oid = parse_object_id(message_id)
    updated = await db.messages.find_one_and_update(
        {"_id": oid, "user_id": user.uid},
        {"$set": {"archived": False}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found")
    return message_doc_to_out(updated)


@router.delete("/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_message_route(
    message_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> None:
    """Delete a single chat message owned by the current user (F3)."""
    oid = parse_object_id(message_id)
    res = await db.messages.delete_one({"_id": oid, "user_id": user.uid})
    if int(getattr(res, "deleted_count", 0)) == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found")


@router.post("/stt")
async def speech_to_text(
    request: Request,
    _user: AuthenticatedUser = Depends(get_current_user),
) -> dict[str, str]:
    """Transcribe recorded voice clip from expo-audio for Chat input."""
    body = await request.body()
    if not body:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Empty audio clip")
    mime = request.headers.get("content-type", "audio/webm").split(";")[0].strip()
    text = await transcribe_audio_clip(body, mime=mime)
    return {"text": text}
