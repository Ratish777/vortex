import math
from typing import AsyncIterator

import httpx

from app.config import get_settings
from app.providers.base import Embedder, LLM, ProviderHealth


def _normalize_slice(vec: list[float], dims: int) -> list[float]:
    if dims > 0 and len(vec) > dims:
        vec = vec[:dims]
    norm = math.sqrt(sum(v * v for v in vec))
    return [v / norm for v in vec] if norm > 0.0 else vec


class OllamaProvider(LLM, Embedder):
    """Local Ollama adapter for LLM chat (/api/chat) and embeddings (/api/embed)."""

    provider_name = "ollama"
    mode = "offline"

    def __init__(self) -> None:
        settings = get_settings()
        self.base_url = (settings.ollama_url or "http://localhost:11434").rstrip("/")
        self.model = settings.ollama_model or "qwen2.5:3b"
        self.embed_model = (
            (settings.local_embed_model or "qwen3-embedding:0.6b")
            .removeprefix("local:")
            .removeprefix("ollama:")
        )

    @staticmethod
    def _resolve_embed_model(model: str, fallback: str) -> str:
        clean = (model or "").removeprefix("local:").removeprefix("ollama:").strip()
        return clean or fallback

    async def generate_light(self, prompt: str) -> str:
        return await self.generate_main("Be concise.", prompt)

    async def generate_main(self, system: str, prompt: str) -> str:
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(
                f"{self.base_url}/api/chat",
                json={
                    "model": self.model,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": prompt},
                    ],
                    "stream": False,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return (data.get("message", {}).get("content") or "").strip()

    async def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        text = await self.generate_main(system, prompt)
        yield text

    async def embed_documents(self, texts: list[str], model: str, dims: int) -> list[list[float]]:
        if not texts:
            return []
        target_model = self._resolve_embed_model(model, self.embed_model)
        async with httpx.AsyncClient(timeout=180.0) as client:
            resp = await client.post(
                f"{self.base_url}/api/embed",
                json={"model": target_model, "input": texts},
            )
            resp.raise_for_status()
            data = resp.json()
            raw_vecs = data.get("embeddings") or []
            return [_normalize_slice([float(x) for x in v], dims) for v in raw_vecs]

    async def embed_query(self, text: str, model: str, dims: int) -> list[float]:
        target_model = self._resolve_embed_model(model, self.embed_model)
        prompt_text = (
            f"Instruct: Given a web search query, retrieve relevant passages that answer the query\nQuery: {text}"
            if "qwen3-embedding" in target_model.lower()
            else text
        )
        vecs = await self.embed_documents([prompt_text], model=target_model, dims=dims)
        return vecs[0] if vecs else []

    async def health_check(self) -> ProviderHealth:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                if resp.status_code != 200:
                    return ProviderHealth(
                        id="ollama",
                        label="Ollama (Local)",
                        stage="llm",
                        mode="offline",
                        healthy=False,
                        detail=f"HTTP {resp.status_code}",
                    )
                models = [m.get("name", "") for m in resp.json().get("models", [])]
                return ProviderHealth(
                    id="ollama",
                    label="Ollama (Local)",
                    stage="llm",
                    mode="offline",
                    healthy=True,
                    detail=f"Running ({len(models)} models; LLM {self.model}, Embed {self.embed_model})",
                )
        except Exception as exc:
            return ProviderHealth(
                id="ollama",
                label="Ollama (Local)",
                stage="llm",
                mode="offline",
                healthy=False,
                detail=f"Not reachable at {self.base_url}: {str(exc)[:100]}",
            )
