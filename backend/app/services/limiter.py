import asyncio
import hashlib
import random
import time
from typing import Any, Awaitable, Callable, TypeVar

T = TypeVar("T")


class RateLimitExceededError(RuntimeError):
    """Raised cleanly when local token bucket or upstream quota is exhausted."""


class RetryableProviderError(RuntimeError):
    """Transient 429/503/network error eligible for tenacity/jitter backoff."""


class TokenBucket:
    """Async token bucket limiter per provider/model (F5)."""

    def __init__(self, rate_per_sec: float = 5.0, capacity: float = 10.0) -> None:
        self.rate = rate_per_sec
        self.capacity = capacity
        self.tokens = capacity
        self.updated = time.monotonic()
        self._lock = asyncio.Lock()

    async def acquire(self, tokens: float = 1.0, wait_timeout: float = 2.0) -> None:
        deadline = time.monotonic() + wait_timeout
        while True:
            async with self._lock:
                now = time.monotonic()
                elapsed = now - self.updated
                self.tokens = min(self.capacity, self.tokens + elapsed * self.rate)
                self.updated = now
                if self.tokens >= tokens:
                    self.tokens -= tokens
                    return
                wait_for = (tokens - self.tokens) / max(self.rate, 0.1)
            if time.monotonic() + wait_for > deadline:
                raise RateLimitExceededError("Provider token bucket exhausted; retry shortly.")
            await asyncio.sleep(min(wait_for, 0.25))


class CircuitBreaker:
    """Skips a failing provider for a cool-down period after consecutive failures (F5)."""

    def __init__(self, failure_threshold: int = 2, cooldown_seconds: float = 30.0) -> None:
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self._failures: dict[str, int] = {}
        self._open_until: dict[str, float] = {}

    def is_open(self, provider: str) -> bool:
        until = self._open_until.get(provider, 0.0)
        if until > time.monotonic():
            return True
        if until > 0.0:
            self._open_until.pop(provider, None)
            self._failures[provider] = 0
        return False

    def record_success(self, provider: str) -> None:
        self._failures[provider] = 0
        self._open_until.pop(provider, None)

    def record_failure(self, provider: str) -> None:
        count = self._failures.get(provider, 0) + 1
        self._failures[provider] = count
        if count >= self.failure_threshold:
            self._open_until[provider] = time.monotonic() + self.cooldown_seconds

    def reset(self) -> None:
        self._failures.clear()
        self._open_until.clear()


class CentralLimiter:
    """
    Central F5 quota protection:
    - Token bucket per provider/model
    - Tenacity-style exponential backoff with jitter on 429/503
    - Circuit breaker across failover chain
    - Studio/heavy job concurrency cap
    - Deterministic in-memory/DB result cache
    """

    def __init__(self) -> None:
        self._buckets: dict[str, TokenBucket] = {}
        self.circuit = CircuitBreaker()
        self.studio_sem = asyncio.Semaphore(2)
        self._result_cache: dict[str, tuple[float, Any]] = {}

    def bucket_for(self, key: str, rate: float = 10.0, capacity: float = 20.0) -> TokenBucket:
        if key not in self._buckets:
            self._buckets[key] = TokenBucket(rate_per_sec=rate, capacity=capacity)
        return self._buckets[key]

    @staticmethod
    def cache_key(*parts: str) -> str:
        raw = "\n".join(parts).encode("utf-8")
        return hashlib.sha256(raw).hexdigest()

    def get_cached(self, key: str) -> Any | None:
        entry = self._result_cache.get(key)
        if not entry:
            return None
        expires_at, value = entry
        if expires_at < time.monotonic():
            self._result_cache.pop(key, None)
            return None
        return value

    def set_cached(self, key: str, value: Any, ttl_seconds: float = 300.0) -> None:
        if len(self._result_cache) > 500:
            self._result_cache.clear()
        self._result_cache[key] = (time.monotonic() + ttl_seconds, value)

    async def run_with_backoff(
        self,
        *,
        provider: str,
        model: str,
        fn: Callable[[], Awaitable[T]],
        max_attempts: int = 4,
        max_wait_seconds: float = 8.0,
        wait_timeout: float = 10.0,
    ) -> T:
        """Execute fn under token bucket + backoff with jitter on 429/503."""
        bucket = self.bucket_for(f"{provider}:{model}")
        await bucket.acquire(wait_timeout=wait_timeout)

        try:
            from tenacity import AsyncRetrying, retry_if_exception, stop_after_attempt, wait_random_exponential

            def _is_retryable(exc: BaseException) -> bool:
                msg = str(exc).lower()
                return (
                    isinstance(exc, RetryableProviderError)
                    or "429" in msg
                    or "503" in msg
                    or "resource_exhausted" in msg
                )

            async for attempt in AsyncRetrying(
                stop=stop_after_attempt(max_attempts),
                wait=wait_random_exponential(multiplier=0.5, max=max_wait_seconds),
                retry=retry_if_exception(_is_retryable),
                reraise=True,
            ):
                with attempt:
                    return await fn()
        except ImportError:
            pass

        last_exc: Exception | None = None
        for idx in range(max_attempts):
            try:
                return await fn()
            except Exception as exc:
                last_exc = exc
                msg = str(exc).lower()
                is_transient = (
                    isinstance(exc, RetryableProviderError)
                    or "429" in msg
                    or "503" in msg
                    or "resource_exhausted" in msg
                )
                if not is_transient or idx == max_attempts - 1:
                    raise
                delay = min(max_wait_seconds, (0.5 * (2**idx))) + random.uniform(0.0, 0.25)
                await asyncio.sleep(delay)
        assert last_exc is not None
        raise last_exc


_central_limiter = CentralLimiter()


def get_limiter() -> CentralLimiter:
    """Return process-wide CentralLimiter singleton."""
    return _central_limiter
