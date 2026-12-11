import asyncio
from contextlib import asynccontextmanager
import logging
import os
import time
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from motor.motor_asyncio import AsyncIOMotorClient

from app.config import get_settings
from app.db import ensure_indexes, get_db
from app.jobs.worker import process_one_job
from app.logging_config import configure_logging, request_id_ctx
from app.models.health import HealthResponse
from app.providers.gemini import verify_startup_models
from app.routers import auth, chat, desks, jobs, outline, settings as settings_router, sources, studio
from app.services.limiter import RateLimitExceededError
from app.stores.file_store import get_file_store

settings = get_settings()
configure_logging(settings.sentry_dsn)
req_logger = logging.getLogger("vortex.http")


async def _embedded_worker(stop_event: asyncio.Event) -> None:
    """Run MongoJobRunner inside API process in local dev (disable with EMBEDDED_WORKER=false)."""
    db = get_db()
    file_store = get_file_store()
    while not stop_event.is_set():
        try:
            did_work = await process_one_job(db=db, file_store=file_store, worker_id="api-embedded")
            if not did_work:
                await asyncio.wait_for(stop_event.wait(), timeout=1.5)
        except asyncio.TimeoutError:
            continue
        except Exception:
            await asyncio.sleep(2.0)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize DB indexes and optional local worker loop."""
    stop_event = asyncio.Event()
    worker_task: asyncio.Task | None = None

    if settings.mongodb_uri:
        try:
            await asyncio.wait_for(ensure_indexes(get_db()), timeout=3.0)
        except Exception:
            pass
        if os.getenv("EMBEDDED_WORKER", "true").lower() == "true":
            worker_task = asyncio.create_task(_embedded_worker(stop_event))

    if os.getenv("VERIFY_MODELS_ON_STARTUP", "false").lower() == "true":
        asyncio.create_task(verify_startup_models())

    try:
        yield
    finally:
        stop_event.set()
        if worker_task:
            worker_task.cancel()
            try:
                await worker_task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    """Attach request_id and log structured request timing without PII/document text (F14)."""
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    token = request_id_ctx.set(rid)
    t0 = time.perf_counter()
    try:
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        response.headers["X-Request-ID"] = rid
        req_logger.info("%s %s -> %s (%.1fms)", request.method, request.url.path, response.status_code, elapsed_ms)
        return response
    finally:
        request_id_ctx.reset(token)


@app.exception_handler(RateLimitExceededError)
async def rate_limit_handler(_request: Request, exc: RateLimitExceededError) -> JSONResponse:
    """Return a clean JSON 429 response instead of an unhandled error on quota bursts (F5)."""
    return JSONResponse(status_code=429, content={"detail": str(exc), "retry_after": 1})

app.include_router(auth.router)
app.include_router(desks.router)
app.include_router(sources.router)
app.include_router(jobs.router)
app.include_router(outline.router)
app.include_router(chat.router)
app.include_router(studio.router)
app.include_router(settings_router.router)


async def check_mongodb(uri: str) -> str:
    """Ping MongoDB if configured; return status string without failing health."""
    if not uri:
        return "not_configured"
    client = AsyncIOMotorClient(
        uri,
        serverSelectionTimeoutMS=1500,
        connectTimeoutMS=1500,
        socketTimeoutMS=1500,
    )
    try:
        await asyncio.wait_for(client.admin.command("ping"), timeout=2.0)
        return "ok"
    except Exception:
        return "unreachable"
    finally:
        client.close()


@app.get("/health", response_model=HealthResponse, tags=["health"])
async def health() -> HealthResponse:
    """Return service liveness and optional dependency status."""
    mongo_status = await check_mongodb(settings.mongodb_uri)
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        mongodb=mongo_status,
    )
