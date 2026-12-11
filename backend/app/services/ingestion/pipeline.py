from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import tempfile
from typing import Any

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.config import get_settings
from app.jobs.mongo_runner import MongoJobRunner
from app.services.ingestion.captions import enrich_image_pages
from app.services.ingestion.chunking import build_chunks_for_source
from app.services.ingestion.embedding import Embedder, embed_chunks_with_cache
from app.services.ingestion.outline import build_source_outline
from app.services.ingestion.overview import generate_overview_message
from app.services.ingestion.parsing import parse_file_bytes, parse_link_url
from app.services.safety import compute_sha256, validate_uploaded_file
from app.stores.file_store import FileStore
from app.stores.vector_store import VectorStore, chunk_collection_name


def _stage_done(job: dict[str, Any], stage_name: str) -> bool:
    for s in job.get("stages", []):
        if s.get("name") == stage_name:
            return s.get("status") == "completed"
    return False


async def run_ingest_job(
    *,
    job: dict[str, Any],
    db: AsyncIOMotorDatabase,
    file_store: FileStore,
    vector_store: VectorStore,
    runner: MongoJobRunner,
    worker_id: str,
    embedder: Embedder | None = None,
) -> dict[str, Any]:
    """
    Execute the 10-stage ingestion pipeline idempotently and resumably (F2, F4, F11).
    Returns metrics dict (chunks_total, api_embed_calls) for verification and profiling.
    """
    settings = get_settings()
    job_id = job["_id"]
    user_id = job["user_id"]
    desk_id = job["desk_id"]
    source_id = job["source_id"]

    source = await db.sources.find_one({"_id": ObjectId(source_id), "user_id": user_id, "desk_id": desk_id})
    if not source:
        await runner.fail(job_id, "Source no longer exists.")
        return {"chunks_total": 0, "api_embed_calls": 0}

    desk = await db.desks.find_one({"_id": ObjectId(desk_id), "user_id": user_id})
    embed_key = (desk or {}).get("embed_key") or settings.embed_key

    raw_bytes: bytes | None = None
    file_hash = source.get("file_hash", "")
    parsed_doc: dict[str, Any] = {}
    outline_tree: list[dict[str, Any]] = []
    chunks: list[dict[str, Any]] = []
    api_embed_calls = 0

    try:
        # 1. VALIDATE
        if not _stage_done(job, "validated"):
            await runner.update_stage(job_id, "validated", "running", 0.15, worker_id=worker_id)
            if source.get("type") == "file":
                raw_bytes = await file_store.open(source["storage_key"])
                _, mime = validate_uploaded_file(source["name"], raw_bytes, settings.max_upload_mb)
                file_hash = compute_sha256(raw_bytes)
                await db.sources.update_one(
                    {"_id": source["_id"]},
                    {"$set": {"file_hash": file_hash, "mime": mime, "size": len(raw_bytes), "status": "validated"}},
                )
            else:
                file_hash = compute_sha256(source["url"].encode("utf-8"))
                await db.sources.update_one(
                    {"_id": source["_id"]},
                    {"$set": {"file_hash": file_hash, "status": "validated"}},
                )
            await runner.update_stage(job_id, "validated", "completed", 0.2, worker_id=worker_id)

        # 2. PARSE (with parse_cache keyed by file_hash + parser_version)
        parse_cache_id = f"{file_hash}:{settings.parser_version}"
        cached_parse = await db.parse_cache.find_one({"_id": parse_cache_id})
        if cached_parse and cached_parse.get("storage_key"):
            try:
                parsed_doc = json.loads((await file_store.open(cached_parse["storage_key"])).decode("utf-8"))
            except Exception:
                parsed_doc = {}

        if not _stage_done(job, "parsed") or not parsed_doc:
            await runner.update_stage(job_id, "parsed", "running", 0.3, worker_id=worker_id)
            if not parsed_doc:
                if source.get("type") == "file":
                    if raw_bytes is None:
                        raw_bytes = await file_store.open(source["storage_key"])
                    with tempfile.TemporaryDirectory() as tmpdir:
                        parsed_doc = parse_file_bytes(
                            filename=source["name"],
                            data=raw_bytes,
                            temp_path=Path(tmpdir) / source["name"],
                            max_pages=settings.max_pages,
                        )
                else:
                    parsed_doc = parse_link_url(source["url"])

                parse_key = f"cache/parsed/{parse_cache_id}.json"
                await file_store.save(parse_key, json.dumps(parsed_doc).encode("utf-8"), "application/json")
                try:
                    await db.parse_cache.insert_one({"_id": parse_cache_id, "storage_key": parse_key})
                except Exception:
                    pass

            pages_count = len(parsed_doc.get("pages", []))
            await db.sources.update_one(
                {"_id": source["_id"]},
                {"$set": {"pages": pages_count, "status": "parsed"}},
            )
            await runner.update_stage(job_id, "parsed", "completed", 0.4, worker_id=worker_id)

        # 3. OUTLINE
        existing_outline = await db.outline.find_one({"desk_id": desk_id})
        if not _stage_done(job, "outlined") or not existing_outline:
            await runner.update_stage(job_id, "outlined", "running", 0.45, worker_id=worker_id)
            outline_tree = build_source_outline(
                parsed_doc=parsed_doc,
                source_id=source_id,
                source_name=source["name"],
            )
            merged_tree = [
                ch for ch in (existing_outline or {}).get("tree", []) if ch.get("source_id") != source_id
            ] + outline_tree
            if existing_outline:
                await db.outline.update_one(
                    {"desk_id": desk_id},
                    {"$set": {"tree": merged_tree}},
                )
            else:
                await db.outline.insert_one({"desk_id": desk_id, "tree": merged_tree, "edited": False})
            await runner.update_stage(job_id, "outlined", "completed", 0.5, worker_id=worker_id)
        else:
            outline_tree = [ch for ch in existing_outline.get("tree", []) if ch.get("source_id") == source_id]

        # 4. CHUNK
        await runner.update_stage(job_id, "chunked", "running", 0.55, worker_id=worker_id)
        chunks = build_chunks_for_source(
            pages=parsed_doc.get("pages", []),
            outline_tree=outline_tree,
            user_id=user_id,
            desk_id=desk_id,
            source_id=source_id,
        )
        await db.sources.update_one({"_id": source["_id"]}, {"$set": {"status": "chunked"}})
        await runner.update_stage(job_id, "chunked", "completed", 0.6, worker_id=worker_id)

        # 5. EMBED (resumable: skip chunks already stored in VectorStore; flush each batch immediately)
        stored_hashes = await vector_store.list_stored_chunk_hashes(embed_key, user_id, desk_id, source_id)
        pending_chunks = [c for c in chunks if c["chunk_hash"] not in stored_hashes]

        async def _flush_batch(batch: list[dict[str, Any]]) -> None:
            to_store = [{k: v for k, v in c.items() if k != "embed_text"} for c in batch]
            await vector_store.upsert_chunks(embed_key, to_store)

        if not _stage_done(job, "embedded") or pending_chunks:
            await runner.update_stage(job_id, "embedded", "running", 0.7, worker_id=worker_id)
            if pending_chunks:
                pending_chunks, api_embed_calls = await embed_chunks_with_cache(
                    db=db,
                    chunks=pending_chunks,
                    embed_key=embed_key,
                    embedder=embedder,
                    on_batch_done=_flush_batch,
                )
            await db.sources.update_one({"_id": source["_id"]}, {"$set": {"status": "embedded"}})
            await runner.update_stage(job_id, "embedded", "completed", 0.8, worker_id=worker_id)

        # 6. INDEX (ensure any cache-only chunks are also persisted)
        if not _stage_done(job, "indexed") or pending_chunks:
            await runner.update_stage(job_id, "indexed", "running", 0.84, worker_id=worker_id)
            for c in pending_chunks:
                c.pop("embed_text", None)
            await vector_store.upsert_chunks(embed_key, pending_chunks)
            await runner.update_stage(job_id, "indexed", "completed", 0.88, worker_id=worker_id)

        # 7. SEARCHABLE
        if not _stage_done(job, "searchable"):
            await runner.update_stage(job_id, "searchable", "running", 0.9, worker_id=worker_id)
            await db.sources.update_one({"_id": source["_id"]}, {"$set": {"status": "searchable"}})
            await db.desks.update_one({"_id": ObjectId(desk_id), "user_id": user_id}, {"$set": {"embed_key": embed_key}})
            await db.studio_items.update_many({"desk_id": desk_id, "user_id": user_id}, {"$set": {"stale": True}})
            await runner.update_stage(job_id, "searchable", "completed", 0.92, worker_id=worker_id)

        # 8. ENRICH (caption image-heavy pages)
        if not _stage_done(job, "enriched"):
            await runner.update_stage(job_id, "enriched", "running", 0.94, worker_id=worker_id)
            if source.get("type") == "file" and source["name"].lower().endswith(".pdf"):
                if raw_bytes is None:
                    raw_bytes = await file_store.open(source["storage_key"])
                cap_chunks = await enrich_image_pages(
                    pages=parsed_doc.get("pages", []),
                    pdf_bytes=raw_bytes,
                    user_id=user_id,
                    desk_id=desk_id,
                    source_id=source_id,
                )
                if cap_chunks:
                    cap_chunks, cap_calls = await embed_chunks_with_cache(
                        db=db, chunks=cap_chunks, embed_key=embed_key, embedder=embedder
                    )
                    api_embed_calls += cap_calls
                    for c in cap_chunks:
                        c.pop("embed_text", None)
                    await vector_store.upsert_chunks(embed_key, cap_chunks)
            await db.sources.update_one({"_id": source["_id"]}, {"$set": {"status": "enriched"}})
            await runner.update_stage(job_id, "enriched", "completed", 0.96, worker_id=worker_id)

        # 9. OVERVIEW
        if not _stage_done(job, "overview_ready"):
            await runner.update_stage(job_id, "overview_ready", "running", 0.98, worker_id=worker_id)
            await generate_overview_message(
                db=db,
                user_id=user_id,
                desk_id=desk_id,
                source_name=source["name"],
                outline_tree=outline_tree,
                pages=parsed_doc.get("pages", []),
            )
            await db.sources.update_one({"_id": source["_id"]}, {"$set": {"status": "overview_ready"}})
            await runner.update_stage(job_id, "overview_ready", "completed", 1.0, worker_id=worker_id)

        await runner.complete(job_id, result_ref=source_id)
        return {"chunks_total": len(chunks), "api_embed_calls": api_embed_calls}
    except Exception as exc:
        await db.sources.update_one(
            {"_id": source["_id"]},
            {"$set": {"status": "failed", "error": str(exc)[:500]}},
        )
        await runner.fail(job_id, str(exc))
        raise


async def _list_chunk_collections(db: AsyncIOMotorDatabase, default_embed_key: str) -> list[str]:
    """Return all chunk collection names across MongoDB (or FakeDB in tests)."""
    names: set[str] = {chunk_collection_name(default_embed_key)}
    if hasattr(db, "_cols") and isinstance(getattr(db, "_cols"), dict):
        for name in list(getattr(db, "_cols").keys()):
            if str(name).startswith("chunks_"):
                names.add(str(name))
        return sorted(names)
    try:
        for name in await db.list_collection_names():
            if name.startswith("chunks_"):
                names.add(name)
    except Exception:
        pass
    return sorted(names)


async def _purge_unused_caches(
    db: AsyncIOMotorDatabase,
    *,
    file_hashes: set[str],
    chunk_hashes: set[str],
    chunk_collections: list[str],
) -> None:
    """Remove parse_cache and embedding_cache entries no longer referenced anywhere in DB."""
    for fhash in file_hashes:
        if fhash and not await db.sources.find_one({"file_hash": fhash}):
            await db.parse_cache.delete_many({"_id": {"$regex": f"^{fhash}:"}})

    for chash in chunk_hashes:
        if not chash:
            continue
        still_used = False
        for col_name in chunk_collections:
            if await db[col_name].find_one({"chunk_hash": chash}):
                still_used = True
                break
        if not still_used:
            await db.embedding_cache.delete_many({"_id": {"$regex": f"^{chash}:"}})


async def delete_source_cascade(
    *,
    db: AsyncIOMotorDatabase,
    file_store: FileStore,
    vector_store: VectorStore,
    user_id: str,
    desk_id: str,
    source_id: str,
) -> None:
    """Delete a source and cascade to file storage, all chunk collections, caches, outline, and jobs (F11)."""
    source = await db.sources.find_one({"_id": ObjectId(source_id), "user_id": user_id, "desk_id": desk_id})
    if not source:
        return

    desk = await db.desks.find_one({"_id": ObjectId(desk_id), "user_id": user_id})
    embed_key = (desk or {}).get("embed_key") or get_settings().embed_key

    chunk_cols = await _list_chunk_collections(db, embed_key)
    chunk_filt = {"user_id": user_id, "desk_id": desk_id, "source_id": source_id}
    chunk_hashes: set[str] = set()
    for col_name in chunk_cols:
        docs = await db[col_name].find(chunk_filt).to_list(length=None)
        for d in docs:
            if d.get("chunk_hash"):
                chunk_hashes.add(str(d["chunk_hash"]))
        await db[col_name].delete_many(chunk_filt)

    await vector_store.delete_by_source(embed_key, user_id, desk_id, source_id)
    if source.get("storage_key"):
        await file_store.delete(source["storage_key"])

    outline = await db.outline.find_one({"desk_id": desk_id})
    if outline:
        remaining = [ch for ch in outline.get("tree", []) if ch.get("source_id") != source_id]
        await db.outline.update_one({"desk_id": desk_id}, {"$set": {"tree": remaining}})

    await db.jobs.delete_many({"user_id": user_id, "desk_id": desk_id, "source_id": source_id})
    await db.sources.delete_one({"_id": source["_id"], "user_id": user_id})
    await db.studio_items.update_many({"desk_id": desk_id, "user_id": user_id}, {"$set": {"stale": True}})

    fhashes = {str(source["file_hash"])} if source.get("file_hash") else set()
    await _purge_unused_caches(
        db,
        file_hashes=fhashes,
        chunk_hashes=chunk_hashes,
        chunk_collections=chunk_cols,
    )

    remaining_count = await db.sources.count_documents({"desk_id": desk_id, "user_id": user_id})
    await db.desks.update_one(
        {"_id": ObjectId(desk_id), "user_id": user_id},
        {"$set": {"source_count": remaining_count}},
    )


async def delete_desk_cascade(
    *,
    db: AsyncIOMotorDatabase,
    file_store: FileStore,
    vector_store: VectorStore,
    user_id: str,
    desk_id: str,
) -> None:
    """Delete a Desk and cascade to files, audio, all chunk collections, caches, outline, jobs, messages, and studio items (F11)."""
    desk = await db.desks.find_one({"_id": ObjectId(desk_id), "user_id": user_id})
    if not desk:
        return

    embed_key = desk.get("embed_key") or get_settings().embed_key
    sources = await db.sources.find({"desk_id": desk_id, "user_id": user_id}).to_list(length=None)
    fhashes: set[str] = set()
    for src in sources:
        if src.get("storage_key"):
            await file_store.delete(src["storage_key"])
        if src.get("file_hash"):
            fhashes.add(str(src["file_hash"]))

    studio_items = await db.studio_items.find({"desk_id": desk_id, "user_id": user_id}).to_list(length=None)
    for item in studio_items:
        if item.get("audio_key"):
            await file_store.delete(str(item["audio_key"]))

    chunk_cols = await _list_chunk_collections(db, embed_key)
    chunk_filt = {"user_id": user_id, "desk_id": desk_id}
    chunk_hashes: set[str] = set()
    for col_name in chunk_cols:
        docs = await db[col_name].find(chunk_filt).to_list(length=None)
        for d in docs:
            if d.get("chunk_hash"):
                chunk_hashes.add(str(d["chunk_hash"]))
        await db[col_name].delete_many(chunk_filt)

    await vector_store.delete_by_desk(embed_key, user_id, desk_id)
    await db.sources.delete_many({"desk_id": desk_id, "user_id": user_id})
    await db.jobs.delete_many({"desk_id": desk_id, "user_id": user_id})
    await db.outline.delete_many({"desk_id": desk_id})
    await db.messages.delete_many({"desk_id": desk_id, "user_id": user_id})
    await db.studio_items.delete_many({"desk_id": desk_id, "user_id": user_id})
    await db.desks.delete_one({"_id": desk["_id"], "user_id": user_id})

    await _purge_unused_caches(
        db,
        file_hashes=fhashes,
        chunk_hashes=chunk_hashes,
        chunk_collections=chunk_cols,
    )


async def run_reembed_job(
    *,
    job: dict[str, Any],
    db: AsyncIOMotorDatabase,
    vector_store: VectorStore,
    runner: MongoJobRunner,
    worker_id: str,
    embedder: Embedder | None = None,
) -> int:
    """Re-embed all existing chunks for a Desk under a new embed_key (F4)."""
    from app.stores.vector_store import chunk_collection_name

    job_id = job["_id"]
    user_id = job["user_id"]
    desk_id = job["desk_id"]
    params = job.get("params") or {}
    old_key = str(params.get("old_embed_key", ""))
    new_key = str(params.get("new_embed_key", ""))

    if not new_key:
        await runner.fail(job_id, "Missing new_embed_key.")
        return 0

    try:
        await runner.update_stage(job_id, "running", "running", 0.25, worker_id=worker_id)
        old_col = db[chunk_collection_name(old_key)]
        docs = await old_col.find({"user_id": user_id, "desk_id": desk_id}).to_list(length=None)

        for d in docs:
            d.pop("_id", None)
            d.pop("embedding", None)
            d["embed_text"] = f"{d.get('heading_path', '')}\n\n{d.get('text', '')}".strip()

        if docs:
            total_docs = len(docs)
            processed_docs = 0

            async def _flush_reembed_batch(batch: list[dict[str, Any]]) -> None:
                nonlocal processed_docs
                to_store = [{k: v for k, v in c.items() if k != "embed_text"} for c in batch]
                await vector_store.upsert_chunks(new_key, to_store)
                processed_docs += len(batch)
                progress = min(0.92, 0.25 + 0.65 * (processed_docs / max(total_docs, 1)))
                now = datetime.now(timezone.utc)
                await db.jobs.update_one(
                    {"_id": job_id},
                    {
                        "$set": {
                            "progress": progress,
                            "locked_until": now + timedelta(seconds=180),
                            "updated_at": now,
                        }
                    },
                )

            docs, _ = await embed_chunks_with_cache(
                db=db,
                chunks=docs,
                embed_key=new_key,
                embedder=embedder,
                on_batch_done=_flush_reembed_batch,
            )
            for d in docs:
                d.pop("embed_text", None)
            await vector_store.upsert_chunks(new_key, docs)

        await db.desks.update_one(
            {"_id": ObjectId(desk_id), "user_id": user_id},
            {"$set": {"embed_key": new_key}},
        )
        await db.studio_items.update_many(
            {"desk_id": desk_id, "user_id": user_id},
            {"$set": {"stale": True}},
        )
        if old_key and old_key != new_key:
            await vector_store.delete_by_desk(old_key, user_id, desk_id)

        await runner.update_stage(job_id, "completed", "completed", 1.0, worker_id=worker_id)
        await runner.complete(job_id, result_ref=new_key)
        return len(docs)
    except Exception as exc:
        await runner.fail(job_id, str(exc))
        raise
