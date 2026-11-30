"""Estimate automation likelihood from timing regularity and scanner hints."""

from __future__ import annotations

from datetime import datetime
from statistics import pstdev

from engine.core.bounded_store import BoundedSourceStore
from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.rules.signatures import SCANNER_USER_AGENTS

_DEFAULT_CONFIG = EngineConfig()


class AutomationAnalyzer:
    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        self._config = config
        self._times = BoundedSourceStore(config.max_tracked_sources, config.max_entries_per_source)

    def observe(self, context: RequestContext) -> None:
        self._times.add(context.source_ip, context.timestamp, context.path)

    def likelihood(self, source_ip: str, timestamp: datetime, user_agent: str = "") -> float:
        recent = self._times.window(source_ip, timestamp, 300)
        score = 0.0
        if len(recent) >= 8:
            deltas = [
                (recent[i][0] - recent[i - 1][0]).total_seconds()
                for i in range(1, len(recent))
            ]
            if deltas:
                mean = sum(deltas) / len(deltas)
                jitter = pstdev(deltas) if len(deltas) > 1 else 0.0
                if mean > 0 and jitter / max(mean, 0.001) < 0.25:
                    score += 0.45
                if len(recent) >= 30:
                    score += 0.25
                elif len(recent) >= 12:
                    score += 0.15
                paths = [item[1] for item in recent]
                if len(paths) >= 6 and paths == sorted(paths):
                    score += 0.15

        ua = (user_agent or "").lower()
        if any(marker in ua for marker in SCANNER_USER_AGENTS):
            score += 0.15
        return round(max(0.0, min(1.0, score)), 3)
