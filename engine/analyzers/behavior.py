"""Analyzes behavior of observed source IPs over time."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque


class BehaviorAnalyzer:
    """Calculates behavioral threat score (0.0 - 1.0) based on observed request history."""

    def __init__(self, window_seconds: int = 600, max_tracked: int = 10_000) -> None:
        self.window_seconds = window_seconds
        self.max_tracked = max_tracked
        # IP -> deque of (timestamp, category_str)
        self._events: dict[str, Deque[tuple[float, str]]] = defaultdict(deque)

    def record_event(self, ip: str, category: str) -> None:
        now = time.time()
        dq = self._events[ip]
        dq.append((now, category))
        self._prune(ip, now)

    def _prune(self, ip: str, now: float) -> None:
        dq = self._events[ip]
        cutoff = now - self.window_seconds
        while dq and dq[0][0] < cutoff:
            dq.popleft()

    def score(self, ip: str) -> float:
        now = time.time()
        if ip not in self._events:
            return 0.1
        self._prune(ip, now)
        dq = self._events[ip]
        count = len(dq)
        if count == 0:
            return 0.1

        # Higher request count in window -> higher score
        rate_score = min(0.5, count * 0.05)
        categories = {cat for _, cat in dq}
        diversity_score = min(0.4, len(categories) * 0.1)

        total = min(1.0, 0.1 + rate_score + diversity_score)
        return round(total, 2)
