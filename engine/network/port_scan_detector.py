"""Detects port scans across decoy TCP ports."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.base import BaseDetector


class PortScanDetector(BaseDetector):
    name = "port_scan"
    category = AttackCategory.PORT_SCAN
    description = "Flags source IPs attempting connections across multiple decoy TCP ports"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self.config = config or EngineConfig()
        # IP -> deque of (timestamp, port)
        self._port_attempts: dict[str, Deque[tuple[float, int]]] = defaultdict(deque)

    def record_connection(self, ip: str, port: int) -> None:
        now = time.time()
        dq = self._port_attempts[ip]
        cutoff = now - self.config.port_scan_window_seconds
        while dq and dq[0][0] < cutoff:
            dq.popleft()
        dq.append((now, port))

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        ip = context.source_ip
        dq = self._port_attempts[ip]
        now = time.time()

        cutoff = now - self.config.port_scan_window_seconds
        while dq and dq[0][0] < cutoff:
            dq.popleft()

        distinct_ports = {port for _, port in dq}
        if len(distinct_ports) >= self.config.port_scan_distinct_ports:
            return [
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.HIGH,
                    confidence=0.9,
                    reason=(
                        f"Port scan detected: {len(distinct_ports)} distinct ports probed "
                        f"in {self.config.port_scan_window_seconds}s"
                    ),
                    evidence=f"source_ip={ip} ports={sorted(distinct_ports)}",
                )
            ]
        return []
