"""Event processor that consolidates detection results into SecurityEvents and saves them."""

from __future__ import annotations

import logging
import uuid
from typing import Any

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.events.event import SecurityEvent
from engine.events.storage_interface import EventSink

logger = logging.getLogger(__name__)

_SEVERITY_WEIGHT = {
    Severity.CRITICAL: 5,
    Severity.HIGH: 4,
    Severity.MEDIUM: 3,
    Severity.LOW: 2,
    Severity.INFO: 1,
}


class EventProcessor:
    """Merges multiple DetectionResult objects into a single SecurityEvent."""

    def __init__(
        self,
        sink: EventSink,
        behavior_analyzer: Any = None,
        automation_analyzer: Any = None,
        session_analyzer: Any = None,
    ) -> None:
        self.sink = sink
        self.behavior_analyzer = behavior_analyzer
        self.automation_analyzer = automation_analyzer
        self.session_analyzer = session_analyzer

    async def process(
        self,
        context: RequestContext,
        results: list[DetectionResult],
    ) -> SecurityEvent | None:
        """Process results. If empty, returns None. Otherwise merges and saves."""
        if not results:
            return None

        # Pick the dominant result: highest severity, then highest confidence
        dominant = max(
            results,
            key=lambda r: (_SEVERITY_WEIGHT.get(r.severity, 0), r.confidence),
        )

        avg_confidence = round(sum(r.confidence for r in results) / len(results), 4)
        reasons = [r.reason for r in results if r.reason]
        detector_names = [r.detector for r in results]

        # Evidence dictionary
        merged_evidence: dict[str, Any] = {}
        for r in results:
            if isinstance(r.evidence, dict):
                merged_evidence.update(r.evidence)
            elif isinstance(r.evidence, str):
                merged_evidence[r.detector] = r.evidence

        # Metadata from analyzers if present
        metadata: dict[str, Any] = {}
        if self.behavior_analyzer:
            try:
                metadata["behavior_score"] = self.behavior_analyzer.score(context.source_ip)
            except Exception:
                logger.debug("Behavior analyzer failed", exc_info=True)

        if self.automation_analyzer:
            try:
                ua = context.headers.get("user-agent", "")
                metadata["automation_likelihood"] = self.automation_analyzer.likelihood(
                    context.source_ip, ua
                )
            except Exception:
                logger.debug("Automation analyzer failed", exc_info=True)

        if self.session_analyzer:
            try:
                cookie = context.headers.get("cookie", "")
                metadata["session_id"] = self.session_analyzer.process(context.source_ip, cookie)
            except Exception:
                logger.debug("Session analyzer failed", exc_info=True)

        event = SecurityEvent(
            event_id=str(uuid.uuid4()),
            source_ip=context.source_ip,
            timestamp=context.timestamp,
            attack_category=dominant.category,
            severity=dominant.severity,
            confidence=avg_confidence,
            detection_reasons=reasons,
            evidence=merged_evidence,
            target=context.path,
            method=context.method,
            path=context.path,
            request_id=context.request_id,
            detector_names=detector_names,
            related_results=list(results),
            metadata=metadata,
        )

        try:
            await self.sink.save(event)
        except Exception:
            logger.exception("Failed to save event %s to sink", event.event_id)

        return event
