import asyncio
import logging
import math
from typing import AsyncIterator

from app.config import get_settings
from app.providers.base import Embedder, LLM, ProviderHealth

logger = logging.getLogger("vortex.providers.gemini")


class GeminiProvider(LLM, Embedder):
    """Google Gemini LLM + Embedder adapter via google-genai."""

    provider_name = "gemini"
    mode = "online"

    def __init__(self) -> None:
        settings = get_settings()
        self.api_key = settings.gemini_api_key
        self.main_model = settings.llm_main or settings.llm_light
        self.light_model = settings.llm_light or settings.llm_main

    def _ensure_ready(self) -> None:
        if not self.api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured.")
        if not self.main_model:
            raise RuntimeError("LLM_MAIN / LLM_LIGHT is not configured.")

    async def generate_light(self, prompt: str) -> str:
        self._ensure_ready()
        from google import genai

        client = genai.Client(api_key=self.api_key)
        model = self.light_model or self.main_model
        resp = await asyncio.to_thread(
            lambda: client.models.generate_content(model=model, contents=prompt)
        )
        return (resp.text or "").strip()

    async def generate_main(self, system: str, prompt: str) -> str:
        self._ensure_ready()
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self.api_key)
        config = types.GenerateContentConfig(
            system_instruction=system,
            temperature=0.2,
            tools=None,
        )
        resp = await asyncio.to_thread(
            lambda: client.models.generate_content(
                model=self.main_model,
                contents=prompt,
                config=config,
            )
        )
        return (resp.text or "").strip()

    async def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        self._ensure_ready()
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self.api_key)
        config = types.GenerateContentConfig(
            system_instruction=system,
            temperature=0.2,
            tools=None,
        )
        queue: asyncio.Queue[str | Exception | None] = asyncio.Queue()

        def _producer() -> None:
            try:
                for chunk in client.models.generate_content_stream(
                    model=self.main_model,
                    contents=prompt,
                    config=config,
                ):
                    if chunk.text:
                        queue.put_nowait(chunk.text)
            except Exception as exc:
                queue.put_nowait(exc)
            finally:
                queue.put_nowait(None)

        task = asyncio.create_task(asyncio.to_thread(_producer))
        try:
            while True:
                item = await queue.get()
                if item is None:
                    break
                if isinstance(item, Exception):
                    raise item
                yield item
        finally:
            await task

    async def embed_documents(self, texts: list[str], model: str, dims: int) -> list[list[float]]:
        if not self.api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured.")
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self.api_key)

        def _call() -> list[list[float]]:
            content_items = [
                types.Content(parts=[types.Part.from_text(text=t)]) for t in texts
            ]
            resp = client.models.embed_content(
                model=model,
                contents=content_items,
                config=types.EmbedContentConfig(
                    task_type="RETRIEVAL_DOCUMENT",
                    output_dimensionality=dims,
                ),
            )
            vectors: list[list[float]] = []
            for emb in resp.embeddings or []:
                vals = list(emb.values or [])
                if dims < 3072 and vals:
                    norm = math.sqrt(sum(v * v for v in vals)) or 1.0
                    vals = [v / norm for v in vals]
                vectors.append(vals)
            return vectors

        return await asyncio.to_thread(_call)

    async def embed_query(self, text: str, model: str, dims: int) -> list[float]:
        if not self.api_key:
            raise RuntimeError("GEMINI_API_KEY is not configured.")
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=self.api_key)

        def _call() -> list[float]:
            resp = client.models.embed_content(
                model=model,
                contents=[text],
                config=types.EmbedContentConfig(
                    task_type="RETRIEVAL_QUERY",
                    output_dimensionality=dims,
                ),
            )
            vals = list(resp.embeddings[0].values or []) if resp.embeddings else []
            if dims < 3072 and vals:
                norm = math.sqrt(sum(v * v for v in vals)) or 1.0
                vals = [v / norm for v in vals]
            return vals

        return await asyncio.to_thread(_call)

    async def list_available_models(self) -> list[str]:
        """List model IDs accessible to GEMINI_API_KEY."""
        if not self.api_key:
            return []
        from google import genai

        client = genai.Client(api_key=self.api_key)

        def _list() -> list[str]:
            return [m.name.removeprefix("models/") for m in client.models.list() if getattr(m, "name", None)]

        return await asyncio.to_thread(_list)

    async def health_check(self) -> ProviderHealth:
        if not self.api_key:
            return ProviderHealth(
                id="gemini",
                label="Google Gemini",
                stage="llm",
                mode="online",
                healthy=False,
                detail="GEMINI_API_KEY not set",
            )
        try:
            models = await asyncio.wait_for(self.list_available_models(), timeout=5.0)
            missing = [
                m for m in [self.main_model, self.light_model] if m and m not in models
            ]
            if missing:
                return ProviderHealth(
                    id="gemini",
                    label="Google Gemini",
                    stage="llm",
                    mode="online",
                    healthy=False,
                    detail=f"Configured model(s) missing: {', '.join(missing)}",
                )
            return ProviderHealth(
                id="gemini",
                label="Google Gemini",
                stage="llm",
                mode="online",
                healthy=True,
                detail=f"Ready ({self.main_model or 'configured'})",
            )
        except Exception as exc:
            return ProviderHealth(
                id="gemini",
                label="Google Gemini",
                stage="llm",
                mode="online",
                healthy=False,
                detail=str(exc)[:160],
            )


async def verify_startup_models() -> None:
    """Section 13: Verify configured Gemini models once at startup and log clear errors if missing."""
    settings = get_settings()
    if not settings.gemini_api_key:
        return
    provider = GeminiProvider()
    try:
        available = await asyncio.wait_for(provider.list_available_models(), timeout=5.0)
        for env_name, val in [
            ("LLM_MAIN", settings.llm_main),
            ("LLM_LIGHT", settings.llm_light),
            ("LLM_HEAVY", settings.llm_heavy),
            ("EMBED_MODEL", settings.embed_model),
        ]:
            if val and val not in available:
                logger.error("Configured %s='%s' was not found in Gemini models list.", env_name, val)
    except Exception as exc:
        logger.warning("Startup Gemini model check skipped/failed: %s", exc)
