from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.auth import AuthenticatedUser, get_current_user
from app.db import get_db
from app.deps import get_owned_desk, parse_object_id
from app.models.job import JobOut, job_doc_to_out

router = APIRouter(tags=["jobs"])


@router.get("/jobs/{job_id}", response_model=JobOut)
async def get_job(
    job_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> JobOut:
    """Return status and stage timings for a job owned by the current user (F3)."""
    oid = parse_object_id(job_id)
    doc = await db.jobs.find_one({"_id": oid, "user_id": user.uid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")
    return job_doc_to_out(doc)


@router.get("/desks/{desk_id}/jobs", response_model=list[JobOut])
async def list_desk_jobs(
    active: bool = Query(default=False),
    desk: dict[str, Any] = Depends(get_owned_desk),
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> list[JobOut]:
    """List jobs for an owned Desk (used by single Desk-level polling in UI)."""
    filt: dict[str, Any] = {"desk_id": str(desk["_id"]), "user_id": user.uid}
    docs = await db.jobs.find(filt).to_list(length=200)
    if active:
        docs = [d for d in docs if d.get("status") in {"queued", "running"}]
    docs.sort(key=lambda d: d.get("created_at", datetime.now(timezone.utc)), reverse=True)
    return [job_doc_to_out(d) for d in docs]


@router.post("/jobs/{job_id}/retry", response_model=JobOut)
async def retry_job(
    job_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> JobOut:
    """Re-queue a failed or stalled job, preserving completed stages for resume (F2)."""
    oid = parse_object_id(job_id)
    doc = await db.jobs.find_one({"_id": oid, "user_id": user.uid})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found")

    stages = doc.get("stages", [])
    for s in stages:
        if s.get("status") in {"failed", "running"}:
            s["status"] = "pending"
            s["ended"] = None

    now = datetime.now(timezone.utc)
    await db.jobs.update_one(
        {"_id": oid, "user_id": user.uid},
        {
            "$set": {
                "status": "queued",
                "last_error": "",
                "stages": stages,
                "locked_by": None,
                "locked_until": None,
                "updated_at": now,
            }
        },
    )
    updated = await db.jobs.find_one({"_id": oid, "user_id": user.uid})
    return job_doc_to_out(updated)  # type: ignore[arg-type]
