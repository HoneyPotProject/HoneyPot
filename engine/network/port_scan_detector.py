"""Flags one IP connecting to many decoy ports inside a short window."""

from __future__ import annotations

from datetime import datetime, timezone

from engine.core.bounded_store import BoundedSourceStore
from engine.core.config import EngineConfig
from engine.core.detection import AttackCategory, DetectionResult, Severity

_DEFAULT_CONFIG = EngineConfig()


class PortScanDetector:
    name = "port_scan"
    category = AttackCategory.PORT_SCAN
    description = "Flags connections across multiple decoy ports from one IP"
    version = "1.0"
    enabled = True
    detection_count = 0

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        self._config = config
        self._store = BoundedSourceStore(config.max_tracked_sources, config.max_entries_per_source)

    def observe(self, source_ip: str, port: int, timestamp: datetime | None = None) -> list[DetectionResult]:
        now = timestamp or datetime.now(timezone.utc)
        self._store.add(source_ip, now, port)
        recent = self._store.window(source_ip, now, self._config.port_scan_window_seconds)
        distinct = {item[1] for item in recent}
        if len(distinct) >= self._config.port_scan_distinct_ports:
            self.detection_count += 1
            return [
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.MEDIUM,
                    confidence=0.75,
                    reason=(
                        f"{len(distinct)} decoy ports contacted in "
                        f"{self._config.port_scan_window_seconds}s"
                    ),
                    evidence=f"ports={sorted(distinct)}",
                )
            ]
        return []
