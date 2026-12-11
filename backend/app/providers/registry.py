from typing import Any, AsyncIterator

from app.config import get_settings
from app.providers.base import Embedder, LLM, ProviderHealth
from app.providers.gemini import GeminiProvider
from app.providers.local_embed import LocalSentenceEmbedder
from app.providers.ollama import OllamaProvider
from app.providers.openrouter import OpenRouterProvider
from app.services.limiter import CentralLimiter, get_limiter


class FailoverLLM(LLM):
    """
    Executes LLM calls across the configured failover chain (default: gemini -> openrouter -> ollama)
    using CentralLimiter's token bucket, backoff with jitter, circuit breaker, and result caching (F5).
    """

    def __init__(
        self,
        providers: list[LLM],
        limiter: CentralLimiter | None = None,
    ) -> None:
        self.providers = providers
        self.limiter = limiter or get_limiter()
        self.provider_name = providers[0].provider_name if providers else "none"
        self.mode = providers[0].mode if providers else "offline"

    async def generate_light(self, prompt: str) -> str:
        cache_key = self.limiter.cache_key("light", prompt)
        cached = self.limiter.get_cached(cache_key)
        if isinstance(cached, str):
            return cached

        last_err: Exception | None = None
        for p in self.providers:
            if self.limiter.circuit.is_open(p.provider_name):
                continue
            try:
                out = await self.limiter.run_with_backoff(
                    provider=p.provider_name,
                    model="light",
                    fn=lambda p=p: p.generate_light(prompt),
                )
                self.limiter.circuit.record_success(p.provider_name)
                self.provider_name = p.provider_name
                self.limiter.set_cached(cache_key, out, ttl_seconds=180.0)
                return out
            except Exception as exc:
                last_err = exc
                self.limiter.circuit.record_failure(p.provider_name)
        raise last_err or RuntimeError("All LLM providers in failover chain failed.")

    async def generate_main(self, system: str, prompt: str) -> str:
        cache_key = self.limiter.cache_key("main", system, prompt)
        cached = self.limiter.get_cached(cache_key)
        if isinstance(cached, str):
            return cached

        last_err: Exception | None = None
        for p in self.providers:
            if self.limiter.circuit.is_open(p.provider_name):
                continue
            try:
                out = await self.limiter.run_with_backoff(
                    provider=p.provider_name,
                    model="main",
                    fn=lambda p=p: p.generate_main(system, prompt),
                )
                self.limiter.circuit.record_success(p.provider_name)
                self.provider_name = p.provider_name
                self.limiter.set_cached(cache_key, out, ttl_seconds=180.0)
                return out
            except Exception as exc:
                last_err = exc
                self.limiter.circuit.record_failure(p.provider_name)
        raise last_err or RuntimeError("All LLM providers in failover chain failed.")

    async def stream_main(self, system: str, prompt: str) -> AsyncIterator[str]:
        last_err: Exception | None = None
        for p in self.providers:
            if self.limiter.circuit.is_open(p.provider_name):
                continue
            try:
                bucket = self.limiter.bucket_for(f"{p.provider_name}:stream")
                await bucket.acquire()
                self.provider_name = p.provider_name
                yielded = False
                async for token in p.stream_main(system, prompt):
                    yielded = True
                    yield token
                if yielded:
                    self.limiter.circuit.record_success(p.provider_name)
                    return
            except Exception as exc:
                last_err = exc
                self.limiter.circuit.record_failure(p.provider_name)
        raise last_err or RuntimeError("All streaming LLM providers failed.")

    async def health_check(self) -> ProviderHealth:
        if not self.providers:
            return ProviderHealth(
                id="failover", label="None", stage="llm", mode="offline", healthy=False, detail="No providers"
            )
        return await self.providers[0].health_check()


def build_llm_chain(
    user_settings: dict[str, Any] | None = None,
    *,
    overrides: dict[str, LLM] | None = None,
) -> FailoverLLM:
    """Return FailoverLLM ordered by user's preferred LLM provider + configured chain."""
    settings = get_settings()
    available: dict[str, LLM] = overrides or {
        "gemini": GeminiProvider(),
        "openrouter": OpenRouterProvider(),
        "ollama": OllamaProvider(),
    }
    if (user_settings or {}).get("local_only"):
        # F15: local-only mode restricts generation strictly to offline providers.
        return FailoverLLM([available["ollama"]] if "ollama" in available else [])

    preferred = ((user_settings or {}).get("tools") or {}).get("llm", "")
    user_order = (user_settings or {}).get("failover_order")
    if isinstance(user_order, list) and user_order:
        order = [str(p).strip().lower() for p in user_order if str(p).strip().lower() in available]
    else:
        order = [p.strip().lower() for p in settings.failover_order.split(",") if p.strip()]
    if preferred and preferred in available:
        order = [preferred] + [p for p in order if p != preferred]
    for fallback_name in ("gemini", "openrouter", "ollama"):
        if fallback_name in available and fallback_name not in order:
            order.append(fallback_name)

    chain = [available[name] for name in order if name in available]
    return FailoverLLM(chain)


def get_embedder_for_key(embed_key: str) -> Embedder:
    """Return online Gemini embedder, Ollama embedder, or local sentence embedder based on embed_key (F4)."""
    if embed_key.startswith("local:ollama:") or embed_key.startswith("ollama:"):
        return OllamaProvider()
    if embed_key.startswith("local:"):
        return LocalSentenceEmbedder()
    return GeminiProvider()


async def get_tools_catalog(user_settings: dict[str, Any] | None = None) -> dict[str, Any]:
    """Return available providers per stage with online/offline badges for Settings > Tools and models."""
    settings = get_settings()
    selected = (user_settings or {}).get("tools") or {}
    failover_order = (user_settings or {}).get("failover_order") or [
        p.strip().lower() for p in settings.failover_order.split(",") if p.strip()
    ]
    catalog = {
        "llm": [
            {"id": "gemini", "label": f"Gemini ({settings.llm_main or 'cloud'})", "mode": "online"},
            {"id": "openrouter", "label": f"OpenRouter ({settings.openrouter_model})", "mode": "online"},
            {"id": "ollama", "label": f"Ollama ({settings.ollama_model or 'qwen2.5:3b'})", "mode": "offline"},
        ],
        "light_model": [
            {"id": "gemini", "label": f"Gemini Light ({settings.llm_light or settings.llm_main or 'flash-lite'})", "mode": "online"},
            {"id": "ollama", "label": f"Ollama Local ({settings.ollama_model or 'qwen2.5:3b'})", "mode": "offline"},
        ],
        "embedder": [
            {"id": "gemini", "label": f"Gemini ({settings.embed_model}:{settings.embed_dims})", "mode": "online"},
            {"id": "local_embed", "label": f"Local ({settings.local_embed_model or 'BAAI/bge-small-en-v1.5'})", "mode": "offline"},
        ],
        "reranker": [
            {"id": "llm_light", "label": "Gemini Flash-Lite Reranker", "mode": "online"},
            {"id": "local_lexical", "label": "Local Cross-Encoder / Lexical", "mode": "offline"},
        ],
        "ocr": [
            {"id": "gemini_vision", "label": "Gemini Vision Captions", "mode": "online"},
            {"id": "tesseract", "label": "Tesseract OCR (local)", "mode": "offline"},
        ],
        "tts": [
            {"id": "gemini_tts", "label": "Gemini TTS (cloud default)", "mode": "online"},
            {"id": "local_tts", "label": "Local Piper/Kokoro fallback", "mode": "offline"},
        ],
        "stt": [
            {"id": "gemini_stt", "label": "Gemini Audio STT", "mode": "online"},
            {"id": "faster_whisper", "label": "faster-whisper (local)", "mode": "offline"},
        ],
        "vector_store": [
            {"id": "atlas_vector", "label": "MongoDB Atlas Vector + Numpy Fallback", "mode": "offline"},
        ],
        "parser": [
            {"id": "pymupdf", "label": "PyMuPDF + python-docx/pptx", "mode": "offline"},
        ],
    }
    active_models = {
        "chat_model": settings.llm_main or "gemini",
        "light_model": settings.llm_light or settings.llm_main or "gemini-flash-lite",
        "cloud_embed": f"{settings.embed_model}:{settings.embed_dims}",
        "local_embed": settings.local_embed_model or "BAAI/bge-small-en-v1.5",
        "ollama_model": settings.ollama_model or "qwen2.5:3b",
    }
    return {
        "selected": selected,
        "failover_order": failover_order,
        "active_models": active_models,
        "stages": catalog,
    }


async def test_provider_health(provider_id: str) -> ProviderHealth:
    """Run a real health check on a single provider (for the Test button in Tools and models)."""
    if provider_id == "gemini":
        return await GeminiProvider().health_check()
    if provider_id == "openrouter":
        return await OpenRouterProvider().health_check()
    if provider_id == "ollama":
        return await OllamaProvider().health_check()
    if provider_id == "local_embed":
        return await LocalSentenceEmbedder().health_check()
    return ProviderHealth(
        id=provider_id,
        label=provider_id,
        stage="other",
        mode="offline",
        healthy=True,
        detail="Built-in local adapter available",
    )
