"""Correlates per-source activity over time into a 0-100 behavioural score."""

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import DetectionResult, Severity
from engine.core.windows import SlidingWindowStore

_DEFAULT_CONFIG = EngineConfig()


class BehaviorAnalyzer:
    """Computes a bounded 0-100 activity score per observed source IP."""

    def __init__(self, config: EngineConfig | None = None) -> None:
        self._config = config or _DEFAULT_CONFIG
        self._requests = SlidingWindowStore(
            max_sources=self._config.max_tracked_sources,
            max_entries_per_source=self._config.max_entries_per_source,
        )
        self._detections = SlidingWindowStore(
            max_sources=self._config.max_tracked_sources,
            max_entries_per_source=self._config.max_entries_per_source,
        )

    def record(self, context: RequestContext, results: list[DetectionResult]) -> int:
        now = context.timestamp.timestamp()
        self._requests.record(context.source_ip, context.path, now=now)
        for res in results:
            self._detections.record(
                context.source_ip, (res.category.value, res.severity), now=now
            )

        score = 0
        req_count = self._requests.count(context.source_ip, 60, now=now)
        if req_count >= 20:
            score += 15
        elif req_count >= 10:
            score += 10

        distinct_paths = len(set(self._requests.entries(context.source_ip, 60, now=now)))
        if distinct_paths >= self._config.endpoint_enum_distinct_paths:
            score += 20

        recent_dets = self._detections.entries(context.source_ip, 600, now=now)
        categories = {cat for cat, _ in recent_dets}
        if len(categories) >= 2:
            score += 20
        if sum(1 for _, sev in recent_dets if sev in (Severity.HIGH, Severity.CRITICAL)) >= 2:
            score += 15

        return min(score, 100)
