"""Merges detection results into a consolidated SecurityEvent and sends it to EventSink."""

from datetime import UTC, datetime
import uuid

from engine.analyzers.automation import AutomationAnalyzer
from engine.analyzers.behavior import BehaviorAnalyzer
from engine.analyzers.session_analyzer import SessionAnalyzer
from engine.core.context import RequestContext
from engine.core.detection import DetectionResult, Severity
from engine.events.event import SecurityEvent
from engine.events.storage_interface import EventSink

_SEVERITY_RANK: dict[Severity, int] = {
    Severity.INFO: 0,
    Severity.LOW: 1,
    Severity.MEDIUM: 2,
    Severity.HIGH: 3,
    Severity.CRITICAL: 4,
}


class EventProcessor:
    """Single place where detection results are classified and persisted."""

    def __init__(
        self,
        sink: EventSink,
        behavior_analyzer: BehaviorAnalyzer | None = None,
        automation_analyzer: AutomationAnalyzer | None = None,
        session_analyzer: SessionAnalyzer | None = None,
    ) -> None:
        self._sink = sink
        self._behavior_analyzer = behavior_analyzer
        self._automation_analyzer = automation_analyzer
        self._session_analyzer = session_analyzer

    async def process(
        self,
        context: RequestContext,
        results: list[DetectionResult],
    ) -> SecurityEvent | None:
        if not results:
            return None

        metadata: dict[str, object] = {}
        if self._behavior_analyzer is not None:
            metadata["behavior_score"] = self._behavior_analyzer.record(context, results)
        if self._automation_analyzer is not None:
            metadata["automation_score"] = self._automation_analyzer.score(context)
        if self._session_analyzer is not None:
            session = self._session_analyzer.record(
                context.source_ip, context.timestamp.timestamp()
            )
            metadata["session_request_count"] = session.request_count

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
            metadata=metadata,
        )
        await self._sink.save(event)
        return event

    async def process_port_scan(
        self,
        source_ip: str,
        result: DetectionResult,
        *,
        port: int,
    ) -> SecurityEvent:
        """Create and persist a SecurityEvent from a decoy TCP port scan detection."""
        target = f"tcp/{port}"
        event = SecurityEvent(
            event_id=str(uuid.uuid4()),
            source_ip=source_ip,
            timestamp=datetime.now(UTC),
            attack_category=result.category,
            severity=result.severity,
            confidence=result.confidence,
            detection_reasons=[result.reason],
            evidence={result.detector: result.evidence},
            target=target,
            method="TCP",
            path=target,
            request_id=str(uuid.uuid4()),
            detector_names=[result.detector],
            related_results=[result],
        )
        await self._sink.save(event)
        return event
