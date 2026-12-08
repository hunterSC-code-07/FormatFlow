import time
from collections import defaultdict, deque
from threading import Lock


class SlidingWindowLimiter:
    """Thread-safe in-memory per-key sliding-window rate limiter (requests per minute)."""

    def __init__(self, window_seconds: int = 60) -> None:
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check_and_record(self, key_id: str, limit: int, now: float | None = None) -> tuple[bool, int]:
        ts = now if now is not None else time.time()
        cutoff = ts - self.window_seconds

        with self._lock:
            q = self._hits[key_id]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                return False, 0
            q.append(ts)
            return True, max(0, limit - len(q))
