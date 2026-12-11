from typing import AsyncIterator

import httpx

from app.config import get_settings
from app.providers.base import LLM, ProviderHealth


class OpenRouterProvider(LLM):
    """OpenRouter OpenAI-compatible fallback LLM adapter."""

    provider_name = "openrouter"
    mode = "online"

    def __init__(self) -> None:
        settings = get_settings()
        self.api_key = settings.openrouter_api_key
        self.model = settings.openrouter_model or "google/gemini-2.0-flash-001"
        self.base_url = "https://openrouter.ai/api/v1"

    def _ensure_ready(self) -> None:
        if not self.api_key:
            raise RuntimeError("OPENROUTER_API_KEY is not configured.")

    async def generate_light(self, prompt: str) -> str:
        return await self.generate_main("Be concise.", prompt)

    async def generate_main(self, system: str, prompt: str) -> str:
        self._ensure_ready()
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{self.base_url}/chat/completions",
                headers={"Authorization": f"Bearer {self.api_key}"},
                json={
                    "model": self.model,
                    "messages": [
                        {"role": "system", "content": system},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.2,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return (data["choices"][0]["message"]["content"] or "").strip()

    async def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        text = await self.generate_main(system, prompt)
        yield text

    async def health_check(self) -> ProviderHealth:
        if not self.api_key:
            return ProviderHealth(
                id="openrouter",
                label="OpenRouter",
                stage="llm",
                mode="online",
                healthy=False,
                detail="OPENROUTER_API_KEY not set",
            )
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(
                    f"{self.base_url}/models",
                    headers={"Authorization": f"Bearer {self.api_key}"},
                )
                ok = resp.status_code == 200
                return ProviderHealth(
                    id="openrouter",
                    label="OpenRouter",
                    stage="llm",
                    mode="online",
                    healthy=ok,
                    detail=f"Ready ({self.model})" if ok else f"HTTP {resp.status_code}",
                )
        except Exception as exc:
            return ProviderHealth(
                id="openrouter",
                label="OpenRouter",
                stage="llm",
                mode="online",
                healthy=False,
                detail=str(exc)[:160],
            )
