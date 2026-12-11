from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Any, AsyncIterator

from app.stores.vector_store import VectorStore  # noqa: F401  (re-exported per section 10)


@dataclass
class ProviderHealth:
    """Health check result shown in Settings > App > Tools and models."""

    id: str
    label: str
    stage: str
    mode: str  # online | offline
    healthy: bool
    detail: str


class Parser(ABC):
    """Document parser stage interface."""

    @abstractmethod
    def parse_file(self, filename: str, data: bytes, temp_path: Path, max_pages: int = 1500) -> dict[str, Any]:
        """Parse bytes into normalized pages and TOC."""


class Embedder(ABC):
    """Embedding stage interface."""

    mode: str = "online"

    @abstractmethod
    async def embed_documents(self, texts: list[str], model: str, dims: int) -> list[list[float]]:
        """Embed document chunks."""

    @abstractmethod
    async def embed_query(self, text: str, model: str, dims: int) -> list[float]:
        """Embed a search query."""


class Reranker(ABC):
    """Chunk reranking stage interface."""

    @abstractmethod
    async def rerank(self, query: str, docs: list[dict[str, Any]], top_k: int = 8) -> list[dict[str, Any]]:
        """Return the top_k most relevant documents."""


class LLM(ABC):
    """Text generation & streaming LLM stage interface."""

    provider_name: str
    mode: str = "online"

    @abstractmethod
    async def generate_light(self, prompt: str) -> str:
        """Fast lightweight task generation (query rewrite, rerank, chapter summary)."""

    @abstractmethod
    async def generate_main(self, system: str, prompt: str) -> str:
        """Main generation (grounded chat, overview, studio)."""

    @abstractmethod
    def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        """Stream answer tokens."""

    @abstractmethod
    async def health_check(self) -> ProviderHealth:
        """Check whether this provider is configured and reachable."""


class TTS(ABC):
    """Text-to-speech stage interface."""

    @abstractmethod
    async def synthesize(self, text: str, voice: str = "default") -> bytes:
        """Return synthesized audio bytes."""


class STT(ABC):
    """Speech-to-text stage interface."""

    @abstractmethod
    async def transcribe(self, audio_bytes: bytes, mime: str = "audio/wav") -> str:
        """Transcribe audio bytes to text."""


class OCR(ABC):
    """OCR / image-captioning stage interface."""

    @abstractmethod
    async def extract_text(self, image_bytes: bytes) -> str:
        """Extract text or figure description from an image."""
