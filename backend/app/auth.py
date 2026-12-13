from dataclasses import dataclass
from pathlib import Path

import firebase_admin
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials

from app.config import get_settings

_bearer = HTTPBearer(auto_error=False)
_firebase_initialized = False


@dataclass(frozen=True)
class AuthenticatedUser:
    """Verified Firebase user extracted from the Bearer ID token."""

    uid: str
    email: str = ""
    name: str = ""


def _ensure_firebase_app() -> None:
    """Initialize Firebase Admin SDK once using service account or ADC."""
    global _firebase_initialized
    if _firebase_initialized or firebase_admin._apps:
        _firebase_initialized = True
        return

    settings = get_settings()
    sa_path = settings.firebase_service_account_path.strip()
    if sa_path:
        resolved = Path(sa_path)
        if not resolved.is_absolute():
            resolved = Path(__file__).resolve().parents[2] / sa_path
        if not resolved.exists():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase service account file not found.",
            )
        cred = credentials.Certificate(str(resolved))
        firebase_admin.initialize_app(cred)
    else:
        firebase_admin.initialize_app()

    _firebase_initialized = True


async def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> AuthenticatedUser:
    """Verify the Firebase ID token from Authorization: Bearer <token>."""
    if creds is None or not creds.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
        )

    try:
        _ensure_firebase_app()
        decoded = firebase_auth.verify_id_token(creds.credentials, clock_skew_seconds=10)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Firebase token",
        ) from exc

    return AuthenticatedUser(
        uid=decoded["uid"],
        email=decoded.get("email", ""),
        name=decoded.get("name", ""),
    )
