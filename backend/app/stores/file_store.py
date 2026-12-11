from abc import ABC, abstractmethod
from pathlib import Path

from app.config import get_settings


class FileStore(ABC):
    """Durable file storage interface (F1): local folder in dev, R2/S3 in prod."""

    @abstractmethod
    async def save(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        """Persist bytes at key and return the storage key."""

    @abstractmethod
    async def open(self, key: str) -> bytes:
        """Read bytes for key."""

    @abstractmethod
    async def delete(self, key: str) -> None:
        """Delete key if it exists."""

    @abstractmethod
    async def signed_upload_url(
        self, key: str, content_type: str = "application/octet-stream", expires_in: int = 900
    ) -> str | None:
        """Return a presigned PUT URL when supported (S3/R2), or None in local mode."""


class LocalFileStore(FileStore):
    """Filesystem-backed FileStore for local development."""

    def __init__(self, root_dir: str | Path) -> None:
        self.root = Path(root_dir).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, key: str) -> Path:
        clean = key.lstrip("/\\")
        target = (self.root / clean).resolve()
        if self.root != target and self.root not in target.parents:
            raise ValueError("Invalid storage key")
        return target

    async def save(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        path = self._safe_path(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return key

    async def open(self, key: str) -> bytes:
        path = self._safe_path(key)
        if not path.exists():
            raise FileNotFoundError(f"Missing file: {key}")
        return path.read_bytes()

    async def delete(self, key: str) -> None:
        if not key:
            return
        path = self._safe_path(key)
        if path.exists() and path.is_file():
            path.unlink()

    async def signed_upload_url(
        self, key: str, content_type: str = "application/octet-stream", expires_in: int = 900
    ) -> str | None:
        return None


class S3FileStore(FileStore):
    """S3 / Cloudflare R2 FileStore using boto3."""

    def __init__(self, endpoint: str, bucket: str, access_key: str, secret_key: str) -> None:
        import boto3
        from botocore.client import Config

        self.bucket = bucket
        self.client = boto3.client(
            "s3",
            endpoint_url=endpoint or None,
            aws_access_key_id=access_key,
            aws_secret_access_key=secret_key,
            config=Config(signature_version="s3v4"),
            region_name="auto",
        )

    async def save(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type)
        return key

    async def open(self, key: str) -> bytes:
        resp = self.client.get_object(Bucket=self.bucket, Key=key)
        return resp["Body"].read()

    async def delete(self, key: str) -> None:
        if not key:
            return
        self.client.delete_object(Bucket=self.bucket, Key=key)

    async def signed_upload_url(
        self, key: str, content_type: str = "application/octet-stream", expires_in: int = 900
    ) -> str | None:
        return self.client.generate_presigned_url(
            "put_object",
            Params={"Bucket": self.bucket, "Key": key, "ContentType": content_type},
            ExpiresIn=expires_in,
        )


def get_file_store() -> FileStore:
    """Factory returning the configured FileStore implementation."""
    settings = get_settings()
    if settings.file_store.lower() == "s3":
        return S3FileStore(
            endpoint=settings.s3_endpoint,
            bucket=settings.s3_bucket,
            access_key=settings.s3_key,
            secret_key=settings.s3_secret,
        )
    return LocalFileStore(settings.local_storage_dir)
