"""Estimates automation likelihood based on timing regularity and User-Agent."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque

from engine.rules.signatures import KNOWN_SCANNERS


class AutomationAnalyzer:
    """Calculates automation likelihood (0.0 - 1.0)."""

    def __init__(self, max_history: int = 50) -> None:
        self.max_history = max_history
        self._timestamps: dict[str, Deque[float]] = defaultdict(lambda: deque(maxlen=self.max_history))

    def likelihood(self, ip: str, user_agent: str = "") -> float:
        now = time.time()
        dq = self._timestamps[ip]
        dq.append(now)

        base_score = 0.1

        # Check scanner UA
        if user_agent:
            for scanner in KNOWN_SCANNERS:
                if scanner.search(user_agent):
                    return 0.95

        # Check request intervals
        if len(dq) >= 4:
            intervals = [dq[i] - dq[i - 1] for i in range(1, len(dq))]
            avg_interval = sum(intervals) / len(intervals)
            # High speed
            if avg_interval < 0.2:
                base_score = max(base_score, 0.85)
            elif avg_interval < 1.0:
                base_score = max(base_score, 0.65)

            # Very low jitter in intervals implies script/bot
            variance = sum((x - avg_interval) ** 2 for x in intervals) / len(intervals)
            if variance < 0.05 and avg_interval < 2.0:
                base_score = max(base_score, 0.8)

        return round(min(1.0, base_score), 2)
