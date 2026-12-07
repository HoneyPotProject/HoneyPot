"""Detects port scans across decoy TCP ports and HTTP CONNECT probes."""

from __future__ import annotations

import time
from collections import deque
from typing import Deque

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.base import BaseDetector
from engine.network.ip_utils import normalize_ip


def _clean_ip(ip: str) -> str:
    try:
        return normalize_ip(ip)
    except ValueError:
        return ip.strip() or "unknown"


class PortScanDetector(BaseDetector):
    name = "port_scan"
    category = AttackCategory.PORT_SCAN
    description = "Flags source IPs probing multiple decoy TCP ports within a sliding window"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self.config = config or EngineConfig()
        # IP -> deque of (timestamp, port)
        self._port_attempts: dict[str, Deque[tuple[float, int]]] = {}
        # IP -> (last_alert_ts, frozenset_of_ports_alerted)
        self._last_alert: dict[str, tuple[float, frozenset[int]]] = {}

    def _evict_if_needed(self, ip: str) -> None:
        if ip not in self._port_attempts and len(self._port_attempts) >= self.config.max_tracked_sources:
            oldest = next(iter(self._port_attempts))
            del self._port_attempts[oldest]
            self._last_alert.pop(oldest, None)

    def _prune(self, ip: str, now: float) -> Deque[tuple[float, int]] | None:
        dq = self._port_attempts.get(ip)
        if dq is None:
            return None
        cutoff = now - self.config.port_scan_window_seconds
        while dq and dq[0][0] < cutoff:
            dq.popleft()
        if not dq:
            del self._port_attempts[ip]
            return None
        return dq

    def record_connection(
        self, ip: str, port: int, *, timestamp: float | None = None
    ) -> None:
        """Record an observed TCP connection attempt against a decoy port."""
        clean_ip = _clean_ip(ip)
        now = timestamp if timestamp is not None else time.time()
        self._evict_if_needed(clean_ip)
        dq = self._port_attempts.get(clean_ip)
        if dq is None:
            dq = deque()
            self._port_attempts[clean_ip] = dq
        else:
            cutoff = now - self.config.port_scan_window_seconds
            while dq and dq[0][0] < cutoff:
                dq.popleft()
            while len(dq) >= self.config.max_entries_per_source:
                dq.popleft()
        dq.append((now, int(port)))

    def evaluate_ip(
        self,
        ip: str,
        *,
        now: float | None = None,
        latest_port: int | None = None,
        payload_preview: str = "",
        respect_cooldown: bool = True,
    ) -> list[DetectionResult]:
        """Evaluate whether ``ip`` has crossed the port scan threshold."""
        clean_ip = _clean_ip(ip)
        current_time = now if now is not None else time.time()
        dq = self._prune(clean_ip, current_time)
        if not dq:
            return []

        distinct_ports = sorted({p for _, p in dq})
        if len(distinct_ports) < self.config.port_scan_distinct_ports:
            return []

        port_set = frozenset(distinct_ports)
        if respect_cooldown:
            last = self._last_alert.get(clean_ip)
            if last is not None:
                last_ts, last_ports = last
                if (
                    current_time - last_ts < self.config.port_scan_cooldown_seconds
                    and port_set.issubset(last_ports)
                ):
                    return []
            self._last_alert[clean_ip] = (current_time, port_set)

        is_broad_scan = len(distinct_ports) >= max(self.config.port_scan_distinct_ports * 2, 10)
        severity = Severity.CRITICAL if is_broad_scan else Severity.HIGH
        confidence = 0.95 if is_broad_scan else 0.9

        evidence_parts = [
            f"source_ip={clean_ip}",
            f"ports={distinct_ports}",
            f"attempt_count={len(dq)}",
        ]
        if latest_port is not None:
            evidence_parts.append(f"latest_port={latest_port}")
        if payload_preview:
            safe_preview = " ".join(payload_preview.split())[:100]
            evidence_parts.append(f"probe={safe_preview!r}")

        return [
            DetectionResult(
                detector=self.name,
                category=self.category,
                severity=severity,
                confidence=confidence,
                reason=(
                    f"Port scan detected: {len(distinct_ports)} distinct ports probed "
                    f"in {self.config.port_scan_window_seconds}s"
                ),
                evidence=" ".join(evidence_parts)[:200],
            )
        ]

    def record_and_evaluate(
        self,
        ip: str,
        port: int,
        *,
        payload_preview: str = "",
        timestamp: float | None = None,
    ) -> list[DetectionResult]:
        """Record a decoy port probe and immediately emit any triggered port scan result."""
        now = timestamp if timestamp is not None else time.time()
        self.record_connection(ip, port, timestamp=now)
        results = self.evaluate_ip(
            ip,
            now=now,
            latest_port=port,
            payload_preview=payload_preview,
            respect_cooldown=True,
        )
        if results:
            self.detection_count += len(results)
        return results

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        # Support HTTP CONNECT proxy-style port probing (e.g., CONNECT host:22)
        if context.method == "CONNECT":
            target = (context.path or "").strip()
            if ":" in target:
                _, _, port_str = target.rpartition(":")
                if port_str.isdigit():
                    port_num = int(port_str)
                    if 1 <= port_num <= 65_535:
                        self.record_connection(context.source_ip, port_num)

        return self.evaluate_ip(context.source_ip, respect_cooldown=False)
