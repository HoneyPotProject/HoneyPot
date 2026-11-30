"""Stateful detector for wordlist-style endpoint enumeration per source IP."""

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.normalizer import normalize
from engine.core.windows import SlidingWindowStore
from engine.detectors.base import BaseDetector

_DEFAULT_CONFIG = EngineConfig()


class EndpointEnumerationDetector(BaseDetector):
    """Flags a single source IP probing many distinct paths in a short window."""

    name = "endpoint_enumeration"
    category = AttackCategory.ENDPOINT_ENUMERATION
    description = "Flags many distinct paths requested by one source in a sliding window"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self._config = config or _DEFAULT_CONFIG
        self._windows = SlidingWindowStore(
            max_sources=self._config.max_tracked_sources,
            max_entries_per_source=self._config.max_entries_per_source,
        )

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        path = normalize(context.path.split("?", 1)[0]) or "/"
        now = context.timestamp.timestamp()

        self._windows.record(context.source_ip, path, now=now)
        recent_paths = self._windows.entries(
            context.source_ip, self._config.endpoint_enum_window_seconds, now=now
        )
        distinct_count = len(set(recent_paths))

        if distinct_count < self._config.endpoint_enum_distinct_paths:
            return []

        confidence = min(
            0.55 + 0.03 * (distinct_count - self._config.endpoint_enum_distinct_paths), 0.9
        )
        return [
            DetectionResult(
                detector=self.name,
                category=self.category,
                severity=Severity.MEDIUM,
                confidence=round(confidence, 2),
                reason=(
                    f"Source probed {distinct_count} distinct paths within "
                    f"{self._config.endpoint_enum_window_seconds}s"
                ),
                evidence=f"distinct_paths={distinct_count}, latest={path[:100]}",
            )
        ]
