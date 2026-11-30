"""Stateful endpoint-enumeration detector: many distinct paths from one IP."""

from __future__ import annotations

from engine.core.bounded_store import BoundedSourceStore
from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.normalizer import normalize
from engine.detectors.base import BaseDetector

_DEFAULT_CONFIG = EngineConfig()


class EndpointEnumerationDetector(BaseDetector):
    name = "endpoint_enumeration"
    category = AttackCategory.ENDPOINT_ENUMERATION
    description = "Flags many distinct paths requested by one source IP"
    version = "1.0"

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        super().__init__()
        self._config = config
        self._store = BoundedSourceStore(config.max_tracked_sources, config.max_entries_per_source)

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        path = normalize(context.path.split("?", 1)[0], self._config)
        self._store.add(context.source_ip, context.timestamp, path)
        recent = self._store.window(
            context.source_ip,
            context.timestamp,
            self._config.endpoint_enum_window_seconds,
        )
        distinct = {item[1] for item in recent}
        if len(distinct) >= self._config.endpoint_enum_distinct_paths:
            return [
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.MEDIUM,
                    confidence=0.7,
                    reason=(
                        f"{len(distinct)} distinct paths in "
                        f"{self._config.endpoint_enum_window_seconds}s"
                    ),
                    evidence=f"distinct={len(distinct)}",
                )
            ]
        return []
