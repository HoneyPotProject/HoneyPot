"""Stateful detector that flags endpoint and URL directory enumeration."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.base import BaseDetector


class EndpointEnumerationDetector(BaseDetector):
    name = "endpoint_enumeration"
    category = AttackCategory.ENDPOINT_ENUMERATION
    description = "Flags rapid scanning of distinct paths from a single source IP in a time window"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self.config = config or EngineConfig()
        # IP -> deque of (timestamp, path)
        self._history: dict[str, Deque[tuple[float, str]]] = defaultdict(deque)

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        now = time.time()
        ip = context.source_ip
        dq = self._history[ip]

        # Prune older than window
        cutoff = now - self.config.endpoint_enum_window_seconds
        while dq and dq[0][0] < cutoff:
            dq.popleft()

        dq.append((now, context.path))

        # Memory bound
        if len(self._history) > self.config.max_tracked_sources:
            first_key = next(iter(self._history))
            del self._history[first_key]

        distinct_paths = {p for _, p in dq}
        if len(distinct_paths) >= self.config.endpoint_enum_distinct_paths:
            return [
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.MEDIUM,
                    confidence=0.75,
                    reason=(
                        f"Endpoint enumeration: {len(distinct_paths)} distinct paths probed "
                        f"in {self.config.endpoint_enum_window_seconds}s"
                    ),
                    evidence=f"source_ip={ip} distinct_paths_count={len(distinct_paths)}",
                )
            ]

        return []
