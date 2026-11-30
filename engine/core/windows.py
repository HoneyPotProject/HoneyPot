"""Bounded sliding-window store with LRU source eviction."""

from collections import OrderedDict, deque
import time
from typing import Any


class SlidingWindowStore:
    """Tracks time-windowed events per source key with bounded memory."""

    def __init__(self, max_sources: int = 10_000, max_entries_per_source: int = 200) -> None:
        self._max_sources = max_sources
        self._max_entries = max_entries_per_source
        self._store: OrderedDict[str, deque[tuple[float, Any]]] = OrderedDict()

    def record(self, key: str, value: Any = None, *, now: float | None = None) -> None:
        ts = time.monotonic() if now is None else now
        if key in self._store:
            self._store.move_to_end(key)
        else:
            if len(self._store) >= self._max_sources:
                self._store.popitem(last=False)
            self._store[key] = deque(maxlen=self._max_entries)
        self._store[key].append((ts, value))

    def entries(self, key: str, window_seconds: float, *, now: float | None = None) -> list[Any]:
        ts = time.monotonic() if now is None else now
        bucket = self._store.get(key)
        if not bucket:
            return []
        cutoff = ts - window_seconds
        while bucket and bucket[0][0] < cutoff:
            bucket.popleft()
        return [val for _, val in bucket]

    def count(self, key: str, window_seconds: float, *, now: float | None = None) -> int:
        return len(self.entries(key, window_seconds, now=now))

    def source_count(self) -> int:
        return len(self._store)
