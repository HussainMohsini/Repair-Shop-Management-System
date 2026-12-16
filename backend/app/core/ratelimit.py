"""Simple fixed-window rate limiter for sensitive endpoints (SRS 7.1/25)."""
from __future__ import annotations

import threading
import time

from app.core.config import settings
from app.core.errors import too_many

_lock = threading.Lock()
_hits: dict[str, list[float]] = {}


def rate_limit(key: str, attempts: int | None = None, window: int | None = None) -> None:
    if attempts is None:
        attempts = settings.rate_limit_attempts
    window = window or settings.rate_limit_window
    now = time.time()
    with _lock:
        hits = [t for t in _hits.get(key, []) if now - t < window]
        if len(hits) >= attempts:
            raise too_many()
        hits.append(now)
        _hits[key] = hits


def reset() -> None:
    with _lock:
        _hits.clear()
