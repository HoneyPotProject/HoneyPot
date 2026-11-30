"""Correlate detections per source IP into a 0-100 behavioural score."""

from __future__ import annotations

from datetime import datetime, timedelta

from engine.core.bounded_store import BoundedSourceStore
from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import DetectionResult, Severity

_DEFAULT_CONFIG = EngineConfig()
_SEVERITY_RANK = {
    Severity.INFO: 0,
    Severity.LOW: 1,
    Severity.MEDIUM: 2,
    Severity.HIGH: 3,
    Severity.CRITICAL: 4,
}


class BehaviorAnalyzer:
    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        self._config = config
        self._requests = BoundedSourceStore(config.max_tracked_sources, config.max_entries_per_source)
        self._results = BoundedSourceStore(config.max_tracked_sources, config.max_entries_per_source)

    def observe(self, context: RequestContext, results: list[DetectionResult]) -> None:
        self._requests.add(context.source_ip, context.timestamp, context.path)
        for result in results:
            self._results.add(context.source_ip, context.timestamp, result)

    def score(self, source_ip: str, timestamp: datetime) -> int:
        recent_req = self._requests.window(source_ip, timestamp, 60)
        recent_10m = self._results.window(source_ip, timestamp, 600)
        recent_5m = self._results.window(source_ip, timestamp, 300)
        score = 0

        if len(recent_req) >= 20:
            score += 15
        elif len(recent_req) >= 8:
            score += 10

        distinct_paths = {item[1] for item in recent_req}
        if len(distinct_paths) >= 15:
            score += 20
        elif len(distinct_paths) >= 8:
            score += 15

        login_hits = sum(1 for _, path in recent_req if "login" in str(path))
        if login_hits >= 5:
            score += 20
        elif login_hits >= 3:
            score += 15

        categories = {item[1].category for item in recent_10m}
        if len(categories) >= 2:
            score += 18

        high = [
            item
            for item in recent_10m
            if _SEVERITY_RANK.get(item[1].severity, 0) >= _SEVERITY_RANK[Severity.HIGH]
        ]
        if len(high) >= 2:
            score += 12

        if recent_5m:
            score += 6

        return max(0, min(100, score))

    @staticmethod
    def band(score: int) -> str:
        if score >= 80:
            return "very_high"
        if score >= 60:
            return "high"
        if score >= 30:
            return "medium"
        return "low"
