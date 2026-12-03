"""Stateful detector for connect-style port scans across decoy TCP ports."""

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.windows import SlidingWindowStore
from engine.detectors.base import BaseDetector

_DEFAULT_CONFIG = EngineConfig()


class PortScanDetector(BaseDetector):
    """Flags a source IP connecting to many distinct decoy ports in a window."""

    name = "port_scan"
    category = AttackCategory.PORT_SCAN
    description = "Flags connections to many distinct decoy TCP ports in a sliding window"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self._config = config or _DEFAULT_CONFIG
        self._windows = SlidingWindowStore(
            max_sources=self._config.max_tracked_sources,
            max_entries_per_source=self._config.max_entries_per_source,
        )

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        """HTTP requests do not trigger TCP port scan detection directly."""
        return []

    def record_connection(
        self, source_ip: str, port: int, *, now: float | None = None
    ) -> DetectionResult | None:
        self._windows.record(source_ip, port, now=now)
        ports = set(
            self._windows.entries(source_ip, self._config.port_scan_window_seconds, now=now)
        )
        if len(ports) < self._config.port_scan_distinct_ports:
            return None

        self.detection_count += 1
        confidence = min(0.6 + 0.05 * (len(ports) - self._config.port_scan_distinct_ports), 0.95)
        return DetectionResult(
            detector=self.name,
            category=self.category,
            severity=Severity.MEDIUM,
            confidence=round(confidence, 2),
            reason=(
                f"Source connected to {len(ports)} distinct decoy ports within "
                f"{self._config.port_scan_window_seconds}s"
            ),
            evidence=f"ports={sorted(ports)[:10]}",
        )
