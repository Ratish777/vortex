from contextvars import ContextVar
import json
import logging
import sys
from typing import Any

request_id_ctx: ContextVar[str] = ContextVar("request_id", default="-")
job_id_ctx: ContextVar[str] = ContextVar("job_id", default="-")


class JsonLogFormatter(logging.Formatter):
    """Structured JSON formatter carrying request_id and job_id without PII/document text (F14)."""

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": self.formatTime(record, self.datefmt),
            "level": record.levelname,
            "logger": record.name,
            "request_id": request_id_ctx.get(),
            "job_id": job_id_ctx.get(),
            "msg": record.getMessage(),
        }
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload)


def configure_logging(sentry_dsn: str = "") -> None:
    """Configure structured JSON logging and optional Sentry SDK."""
    root = logging.getLogger("vortex")
    root.setLevel(logging.INFO)
    if not root.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(JsonLogFormatter())
        root.addHandler(handler)

    if sentry_dsn.strip():
        try:
            import sentry_sdk

            sentry_sdk.init(dsn=sentry_dsn.strip(), traces_sample_rate=0.1)
        except Exception:
            root.warning("Sentry initialization skipped")
