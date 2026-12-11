from datetime import datetime, timezone
from email.parser import BytesParser
from email.policy import default as email_default
import importlib.util
from pathlib import Path
from typing import Any
import uuid

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.auth import AuthenticatedUser, get_current_user
from app.config import get_settings
from app.db import get_db
from app.deps import get_owned_desk, parse_object_id
from app.jobs.mongo_runner import MongoJobRunner
from app.models.source import (
    ConfirmUploadRequest,
    LinkSourceCreate,
    SourceOut,
    SourceUpdate,
    SourceUploadResponse,
    UploadUrlRequest,
    UploadUrlResponse,
    source_doc_to_out,
)
from app.services.ingestion.pipeline import delete_source_cascade
from app.services.safety import compute_sha256, validate_safe_url, validate_uploaded_file
from app.stores.file_store import FileStore, get_file_store
from app.stores.vector_store import AtlasVectorStore, chunk_collection_name

router = APIRouter(tags=["sources"])

_HAS_MULTIPART = bool(
    importlib.util.find_spec("python_multipart") or importlib.util.find_spec("multipart")
)


def _extract_multipart_stdlib(content_type: str, body: bytes) -> tuple[str, bytes]:
    """Stdlib fallback parser when python-multipart is not installed in the env."""
    raw = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("utf-8") + body
    msg = BytesParser(policy=email_default).parsebytes(raw)
    if not msg.is_multipart():
        raise ValueError("Expected multipart/form-data payload.")
    for part in msg.iter_parts():
        filename = part.get_filename()
        if filename:
            payload = part.get_payload(decode=True) or b""
            return Path(filename).name, payload
    raise ValueError("Missing file field in upload.")


async def _handle_file_upload(
    *,
    filename: str,
    data: bytes,
    desk: dict[str, Any],
    user: AuthenticatedUser,
    db: AsyncIOMotorDatabase,
    file_store: FileStore,
) -> SourceUploadResponse:
    settings = get_settings()
    desk_id = str(desk["_id"])
    clean_name = Path(filename or "upload.bin").name

    try:
        _, mime = validate_uploaded_file(clean_name, data, settings.max_upload_mb)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    file_hash = compute_sha256(data)
    source_oid = ObjectId()
    storage_key = f"users/{user.uid}/desks/{desk_id}/{source_oid}_{clean_name}"
    await file_store.save(storage_key, data, mime)

    now = datetime.now(timezone.utc)
    source_doc = {
        "_id": source_oid,
        "desk_id": desk_id,
        "user_id": user.uid,
        "type": "file",
        "name": clean_name,
        "url": "",
        "mime": mime,
        "size": len(data),
        "file_hash": file_hash,
        "storage_key": storage_key,
        "status": "uploaded",
        "pages": 0,
        "error": "",
        "version": 1,
        "included": True,
        "created_at": now,
    }
    await db.sources.insert_one(source_doc)
    await db.desks.update_one(
        {"_id": desk["_id"], "user_id": user.uid},
        {"$inc": {"source_count": 1}, "$set": {"updated_at": now}},
    )

    runner = MongoJobRunner(db)
    job = await runner.enqueue(
        user_id=user.uid,
        desk_id=desk_id,
        kind="ingest",
        source_id=str(source_oid),
    )
    return SourceUploadResponse(source=source_doc_to_out(source_doc), job_id=str(job["_id"]))


@router.post("/desks/{desk_id}/sources/upload-url", response_model=UploadUrlResponse)
async def create_upload_url(
    payload: UploadUrlRequest,
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    file_store: FileStore = Depends(get_file_store),
) -> UploadUrlResponse:
    """Return a signed upload URL when using S3/R2, or None for direct upload (F1)."""
    clean_name = Path(payload.filename).name
    key = f"users/{user.uid}/desks/{desk['_id']}/{uuid.uuid4().hex}_{clean_name}"
    url = await file_store.signed_upload_url(key, payload.mime)
    return UploadUrlResponse(storage_key=key, upload_url=url)


@router.post(
    "/desks/{desk_id}/sources/confirm-upload",
    response_model=SourceUploadResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def confirm_signed_upload(
    payload: ConfirmUploadRequest,
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    file_store: FileStore = Depends(get_file_store),
) -> SourceUploadResponse:
    """Register and queue an uploaded file after direct S3/R2 PUT (F1, F2, F3)."""
    desk_id = str(desk["_id"])
    expected_prefix = f"users/{user.uid}/desks/{desk_id}/"
    if not payload.storage_key.startswith(expected_prefix):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid storage key scope.")

    try:
        data = await file_store.open(payload.storage_key)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Uploaded object not found.") from exc

    settings = get_settings()
    clean_name = Path(payload.filename).name
    try:
        _, mime = validate_uploaded_file(clean_name, data, settings.max_upload_mb)
    except ValueError as exc:
        await file_store.delete(payload.storage_key)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    file_hash = compute_sha256(data)
    now = datetime.now(timezone.utc)
    source_oid = ObjectId()
    source_doc = {
        "_id": source_oid,
        "desk_id": desk_id,
        "user_id": user.uid,
        "type": "file",
        "name": clean_name,
        "url": "",
        "mime": mime,
        "size": len(data),
        "file_hash": file_hash,
        "storage_key": payload.storage_key,
        "status": "uploaded",
        "pages": 0,
        "error": "",
        "version": 1,
        "included": True,
        "created_at": now,
    }
    await db.sources.insert_one(source_doc)
    await db.desks.update_one(
        {"_id": desk["_id"], "user_id": user.uid},
        {"$inc": {"source_count": 1}, "$set": {"updated_at": now}},
    )

    runner = MongoJobRunner(db)
    job = await runner.enqueue(
        user_id=user.uid,
        desk_id=desk_id,
        kind="ingest",
        source_id=str(source_oid),
    )
    return SourceUploadResponse(source=source_doc_to_out(source_doc), job_id=str(job["_id"]))


if _HAS_MULTIPART:

    @router.post(
        "/desks/{desk_id}/sources/file",
        response_model=SourceUploadResponse,
        status_code=status.HTTP_202_ACCEPTED,
    )
    async def upload_source_file(
        file: UploadFile = File(...),
        desk: dict[str, Any] = Depends(get_owned_desk),
        user: AuthenticatedUser = Depends(get_current_user),
        db: AsyncIOMotorDatabase = Depends(get_db),
        file_store: FileStore = Depends(get_file_store),
    ) -> SourceUploadResponse:
        """Upload a document, persist it via FileStore, and queue ingestion (F1, F2)."""
        data = await file.read()
        return await _handle_file_upload(
            filename=file.filename or "upload.bin",
            data=data,
            desk=desk,
            user=user,
            db=db,
            file_store=file_store,
        )

else:

    @router.post(
        "/desks/{desk_id}/sources/file",
        response_model=SourceUploadResponse,
        status_code=status.HTTP_202_ACCEPTED,
    )
    async def upload_source_file_fallback(
        request: Request,
        desk: dict[str, Any] = Depends(get_owned_desk),
        user: AuthenticatedUser = Depends(get_current_user),
        db: AsyncIOMotorDatabase = Depends(get_db),
        file_store: FileStore = Depends(get_file_store),
    ) -> SourceUploadResponse:
        """Multipart fallback when python-multipart is not installed."""
        body = await request.body()
        ctype = request.headers.get("content-type", "")
        try:
            filename, data = _extract_multipart_stdlib(ctype, body)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        return await _handle_file_upload(
            filename=filename,
            data=data,
            desk=desk,
            user=user,
            db=db,
            file_store=file_store,
        )


@router.post(
    "/desks/{desk_id}/sources/link",
    response_model=SourceUploadResponse,
    status_code=status.HTTP_202_ACCEPTED,
)
async def add_source_link(
    payload: LinkSourceCreate,
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> SourceUploadResponse:
    """Validate URL with SSRF guard (F6) and queue ingestion job (F2)."""
    try:
        safe_url = validate_safe_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    desk_id = str(desk["_id"])
    now = datetime.now(timezone.utc)
    source_oid = ObjectId()
    source_doc = {
        "_id": source_oid,
        "desk_id": desk_id,
        "user_id": user.uid,
        "type": "link",
        "name": payload.name.strip() or safe_url,
        "url": safe_url,
        "mime": "text/html",
        "size": 0,
        "file_hash": compute_sha256(safe_url.encode("utf-8")),
        "storage_key": "",
        "status": "uploaded",
        "pages": 0,
        "error": "",
        "version": 1,
        "included": True,
        "created_at": now,
    }
    await db.sources.insert_one(source_doc)
    await db.desks.update_one(
        {"_id": desk["_id"], "user_id": user.uid},
        {"$inc": {"source_count": 1}, "$set": {"updated_at": now}},
    )

    runner = MongoJobRunner(db)
    job = await runner.enqueue(
        user_id=user.uid,
        desk_id=desk_id,
        kind="ingest",
        source_id=str(source_oid),
    )
    return SourceUploadResponse(source=source_doc_to_out(source_doc), job_id=str(job["_id"]))


@router.get("/desks/{desk_id}/sources", response_model=list[SourceOut])
async def list_sources(
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[SourceOut]:
    """List sources belonging to the owned Desk."""
    docs = await db.sources.find({"desk_id": str(desk["_id"]), "user_id": user.uid}).to_list(length=500)
    docs.sort(key=lambda d: d.get("created_at", datetime.now(timezone.utc)), reverse=True)
    return [source_doc_to_out(d) for d in docs]


@router.patch("/sources/{source_id}", response_model=SourceOut)
async def update_source(
    source_id: str,
    payload: SourceUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> SourceOut:
    """Rename a source or toggle whether it is included in chat retrieval (F3)."""
    oid = parse_object_id(source_id)
    source = await db.sources.find_one({"_id": oid, "user_id": user.uid})
    if not source:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")

    updates: dict[str, Any] = {}
    if payload.name is not None:
        cleaned = payload.name.strip()
        if not cleaned:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Source name cannot be empty")
        updates["name"] = cleaned
    if payload.included is not None:
        updates["included"] = payload.included

    if updates:
        await db.sources.update_one({"_id": oid, "user_id": user.uid}, {"$set": updates})
        source = await db.sources.find_one({"_id": oid, "user_id": user.uid}) or source
    return source_doc_to_out(source)


@router.delete("/sources/{source_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_source(
    source_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    file_store: FileStore = Depends(get_file_store),
) -> None:
    """Delete a source and cascade to storage, chunks, outline, jobs, and stale flags (F3, F11)."""
    oid = parse_object_id(source_id)
    source = await db.sources.find_one({"_id": oid, "user_id": user.uid})
    if not source:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")

    await delete_source_cascade(
        db=db,
        file_store=file_store,
        vector_store=AtlasVectorStore(db),
        user_id=user.uid,
        desk_id=source["desk_id"],
        source_id=source_id,
    )


@router.get("/sources/{source_id}/page/{page_num}")
async def get_source_page(
    source_id: str,
    page_num: int,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict[str, Any]:
    """Return full parsed text, tables, formulas, and preview metadata for a cited source page."""
    if page_num < 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Page number must be >= 1")

    oid = parse_object_id(source_id)
    source = await db.sources.find_one({"_id": oid, "user_id": user.uid})
    if not source:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")

    desk_id = source["desk_id"]
    desk = await db.desks.find_one({"_id": parse_object_id(desk_id), "user_id": user.uid})
    embed_key = (desk or {}).get("embed_key") or get_settings().embed_key
    col = db[chunk_collection_name(embed_key)]

    all_page_chunks = await col.find(
        {"user_id": user.uid, "desk_id": desk_id, "source_id": source_id, "page": page_num}
    ).to_list(length=200)
    all_source_chunks = await col.find(
        {"user_id": user.uid, "desk_id": desk_id, "source_id": source_id}
    ).to_list(length=5000)

    max_chunk_page = max((int(c.get("page", 1)) for c in all_source_chunks), default=1)
    total_pages = max(int(source.get("pages", 1) or 1), max_chunk_page)

    text_parts: list[str] = []
    tables: list[str] = []
    formulas: list[str] = []
    chapter = ""
    for ch in all_page_chunks:
        if not chapter and ch.get("heading_path"):
            chapter = str(ch["heading_path"])
        kind = str(ch.get("kind", "text"))
        body = str(ch.get("text", "")).strip()
        if not body:
            continue
        if kind == "table":
            tables.append(body)
        elif kind == "formula":
            formulas.append(body)
        else:
            text_parts.append(body)

    mime = str(source.get("mime", ""))
    has_preview = bool(source.get("storage_key") and (mime == "application/pdf" or mime.startswith("image/")))

    return {
        "source_id": source_id,
        "source_name": source.get("name", "Source"),
        "source_type": source.get("type", "file"),
        "mime": mime,
        "page": page_num,
        "total_pages": total_pages,
        "chapter": chapter,
        "full_text": "\n\n".join(text_parts),
        "tables": tables,
        "formulas": formulas,
        "has_preview_image": has_preview,
    }


@router.get("/sources/{source_id}/page/{page_num}/image")
async def get_source_page_image(
    source_id: str,
    page_num: int,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
    file_store: FileStore = Depends(get_file_store),
) -> Response:
    """Render a PDF page or return an uploaded study photo as an image (F3)."""
    if page_num < 1:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Page number must be >= 1")

    oid = parse_object_id(source_id)
    source = await db.sources.find_one({"_id": oid, "user_id": user.uid})
    if not source:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")

    storage_key = source.get("storage_key") or ""
    mime = str(source.get("mime", ""))
    if not storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No binary preview for link source")

    raw_bytes = await file_store.open(storage_key)
    if mime.startswith("image/"):
        return Response(content=raw_bytes, media_type=mime)

    if mime == "application/pdf":
        import fitz

        doc = fitz.open(stream=raw_bytes, filetype="pdf")
        try:
            idx = page_num - 1
            if idx < 0 or idx >= len(doc):
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Page out of range")
            png_bytes = doc[idx].get_pixmap(dpi=135).tobytes("png")
        finally:
            doc.close()
        return Response(content=png_bytes, media_type="image/png")

    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Preview image not supported for this file type")
