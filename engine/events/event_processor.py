"""Merge detector results and analyzer output into one SecurityEvent."""

from __future__ import annotations

import logging
import uuid
from typing import Any

from engine.analyzers.automation import AutomationAnalyzer
from engine.analyzers.behavior import BehaviorAnalyzer
from engine.analyzers.session_analyzer import SessionAnalyzer
from engine.core.context import RequestContext
from engine.core.detection import DetectionResult, Severity
from engine.events.event import SecurityEvent
from engine.events.storage_interface import EventSink

logger = logging.getLogger(__name__)

_SEVERITY_RANK = {
    Severity.INFO: 0,
    Severity.LOW: 1,
    Severity.MEDIUM: 2,
    Severity.HIGH: 3,
    Severity.CRITICAL: 4,
}


class EventProcessor:
    def __init__(
        self,
        sink: EventSink,
        behavior: BehaviorAnalyzer | None = None,
        automation: AutomationAnalyzer | None = None,
        session_analyzer: SessionAnalyzer | None = None,
    ) -> None:
        self._sink = sink
        self._behavior = behavior or BehaviorAnalyzer()
        self._automation = automation or AutomationAnalyzer()
        self._session = session_analyzer or SessionAnalyzer()

    async def process(
        self,
        context: RequestContext,
        results: list[DetectionResult],
    ) -> SecurityEvent | None:
        self._behavior.observe(context, results)
        self._automation.observe(context)
        session_id = self._session.process(context)

        if not results:
            return None

        dominant = max(
            results,
            key=lambda item: (_SEVERITY_RANK.get(item.severity, 0), item.confidence),
        )
        avg_confidence = sum(item.confidence for item in results) / len(results)
        reasons = [item.reason for item in results]
        evidence: dict[str, Any] = {
            "items": [item.evidence for item in results],
            "dominant": dominant.evidence,
        }
        user_agent = ""
        for key, value in context.headers.items():
            if key.lower() == "user-agent":
                user_agent = value
                break

        behavior_score = self._behavior.score(context.source_ip, context.timestamp)
        automation_likelihood = self._automation.likelihood(
            context.source_ip,
            context.timestamp,
            user_agent,
        )

        event = SecurityEvent(
            event_id=str(uuid.uuid4()),
            source_ip=context.source_ip,
            timestamp=context.timestamp,
            attack_category=dominant.category,
            severity=dominant.severity,
            confidence=round(avg_confidence, 4),
            detection_reasons=reasons,
            evidence=evidence,
            target=context.path,
            method=context.method,
            path=context.path,
            request_id=context.request_id,
            detector_names=[item.detector for item in results],
            related_results=list(results),
            metadata={
                "session_id": session_id,
                "behavioral_score": behavior_score,
                "behavior_band": BehaviorAnalyzer.band(behavior_score),
                "automation_likelihood": automation_likelihood,
            },
        )

        try:
            await self._sink.save(event)
        except Exception:
            logger.exception("Event sink failed for request_id=%s", context.request_id)
        return event
