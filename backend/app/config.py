from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
DEFAULT_LOCAL_STORAGE = Path(__file__).resolve().parents[1] / "local_storage"


class Settings(BaseSettings):
    """Application settings loaded from environment variables or .env."""

    app_name: str = "Vortex API"
    app_version: str = "0.2.0"

    mongodb_uri: str = ""
    mongodb_db: str = "vortex"
    redis_url: str = ""
    firebase_service_account_path: str = ""
    allowed_origins: str = "http://localhost:8081,http://localhost:19006"

    file_store: str = "local"  # local or s3
    local_storage_dir: str = str(DEFAULT_LOCAL_STORAGE)
    s3_endpoint: str = ""
    s3_bucket: str = ""
    s3_key: str = ""
    s3_secret: str = ""

    gemini_api_key: str = ""
    llm_main: str = ""
    llm_light: str = ""
    llm_heavy: str = ""
    embed_model: str = "gemini-embedding-2"
    embed_dims: int = 768
    tts_model: str = "gemini-3.8-flash-tts"
    image_model: str = "gemini-3.1-flash-image"
    openrouter_api_key: str = ""
    openrouter_model: str = "google/gemini-2.0-flash-001"
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:3b"
    local_embed_model: str = "BAAI/bge-small-en-v1.5"
    local_embed_dims: int = 384
    failover_order: str = "gemini,openrouter,ollama"

    max_upload_mb: int = 100
    max_pages: int = 1500
    max_caption_pages: int = 40
    parser_version: str = "v1"
    hybrid_search: bool = True
    min_relevance_score: float = 0.22
    sentry_dsn: str = ""

    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins."""
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def embed_key(self) -> str:
        """Canonical embedding version key (F4)."""
        return f"{self.embed_model}:{self.embed_dims}"


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
