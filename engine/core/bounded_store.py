"""Bounded per-IP sliding-window storage for stateful detectors."""

from __future__ import annotations

from collections import OrderedDict, deque
from datetime import datetime, timedelta
from typing import TypeVar

T = TypeVar("T")


class BoundedSourceStore:
    """Map source IP -> deque of (timestamp, value) with eviction."""

    def __init__(self, max_sources: int, max_entries: int) -> None:
        self._max_sources = max_sources
        self._max_entries = max_entries
        self._data: OrderedDict[str, deque[tuple[datetime, T]]] = OrderedDict()

    def add(self, source_ip: str, timestamp: datetime, value: T) -> deque[tuple[datetime, T]]:
        bucket = self._data.get(source_ip)
        if bucket is None:
            while len(self._data) >= self._max_sources:
                self._data.popitem(last=False)
            bucket = deque(maxlen=self._max_entries)
            self._data[source_ip] = bucket
        bucket.append((timestamp, value))
        self._data.move_to_end(source_ip)
        return bucket

    def window(self, source_ip: str, timestamp: datetime, seconds: int) -> list[tuple[datetime, T]]:
        bucket = self._data.get(source_ip)
        if not bucket:
            return []
        cutoff = timestamp - timedelta(seconds=seconds)
        return [item for item in bucket if item[0] >= cutoff]
