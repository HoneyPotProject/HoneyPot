"""Merges detection results into a consolidated SecurityEvent and sends it to EventSink."""

from datetime import UTC, datetime
from typing import Any
import uuid

from engine.core.context import RequestContext
from engine.core.detection import DetectionResult, Severity
from engine.events.event import SecurityEvent
from engine.events.storage_interface import EventSink
from engine.rules.mitre import get_mitre_info

_SEVERITY_RANK: dict[Severity, int] = {
    Severity.INFO: 0,
    Severity.LOW: 1,
    Severity.MEDIUM: 2,
    Severity.HIGH: 3,
    Severity.CRITICAL: 4,
}


class EventProcessor:
    """Single place where detection results are classified and persisted."""

    def __init__(self, sink: EventSink) -> None:
        self._sink = sink

    async def process(
        self,
        context: RequestContext,
        results: list[DetectionResult],
        *,
        metadata: dict[str, Any] | None = None,
    ) -> SecurityEvent | None:
        if not results:
            return None

        primary = max(
            results,
            key=lambda r: (_SEVERITY_RANK[r.severity], r.confidence),
        )
        event = SecurityEvent(
            event_id=str(uuid.uuid4()),
            source_ip=context.source_ip,
            timestamp=context.timestamp,
            attack_category=primary.category,
            severity=primary.severity,
            confidence=max(r.confidence for r in results),
            detection_reasons=[r.reason for r in results],
            evidence={r.detector: r.evidence for r in results},
            target=context.path,
            method=context.method,
            path=context.path,
            request_id=context.request_id,
            detector_names=[r.detector for r in results],
            related_results=list(results),
            metadata=dict(metadata) if metadata else {},
        )
        await self._sink.save(event)
        return event

    async def process_network_result(
        self,
        source_ip: str,
        result: DetectionResult,
        *,
        port: int,
        timestamp: datetime | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> SecurityEvent:
        """Convert a network-layer DetectionResult (e.g. port scan) into a SecurityEvent."""
        merged_meta: dict[str, Any] = {"decoy_port": port, "mitre": get_mitre_info(result.category)}
        if metadata:
            merged_meta.update(metadata)
        event = SecurityEvent(
            event_id=str(uuid.uuid4()),
            source_ip=source_ip,
            timestamp=timestamp or datetime.now(UTC),
            attack_category=result.category,
            severity=result.severity,
            confidence=result.confidence,
            detection_reasons=[result.reason],
            evidence={result.detector: result.evidence},
            target=f"tcp:{port}",
            method="TCP",
            path=f"tcp/{port}",
            request_id=str(uuid.uuid4()),
            detector_names=[result.detector],
            related_results=[result],
            metadata=merged_meta,
        )
        await self._sink.save(event)
        return event
