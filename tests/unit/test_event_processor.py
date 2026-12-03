import asyncio
from datetime import datetime, timezone
from types import MappingProxyType

from engine.analyzers.automation import AutomationAnalyzer
from engine.analyzers.behavior import BehaviorAnalyzer
from engine.analyzers.session_analyzer import SessionAnalyzer
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.events.event import SecurityEvent
from engine.events.event_processor import EventProcessor
from engine.events.storage_interface import EventSink


class MemorySink(EventSink):
    def __init__(self):
        self.events: list[SecurityEvent] = []

    async def save(self, event: SecurityEvent) -> None:
        self.events.append(event)


def test_processor_merges_and_saves():
    sink = MemorySink()
    processor = EventProcessor(
        sink,
        behavior_analyzer=BehaviorAnalyzer(),
        automation_analyzer=AutomationAnalyzer(),
        session_analyzer=SessionAnalyzer(),
    )
    ctx = RequestContext(
        source_ip="10.0.0.8",
        method="GET",
        path="/x",
        query_params=MappingProxyType({}),
        headers=MappingProxyType({}),
        body="",
        timestamp=datetime.now(timezone.utc),
        request_id="req-1",
    )
    results = [
        DetectionResult("A", AttackCategory.XSS, Severity.LOW, 0.4, "low", "xss"),
        DetectionResult("B", AttackCategory.SQL_INJECTION, Severity.HIGH, 0.9, "high", "sqli"),
    ]
    event = asyncio.run(processor.process(ctx, results))
    assert event is not None
    assert event.severity == Severity.HIGH
    assert event.attack_category == AttackCategory.SQL_INJECTION
    assert "behavior_score" in event.metadata
    assert "automation_score" in event.metadata
    assert event.metadata["session_request_count"] == 1
    assert sink.events


def test_processor_skips_empty_results():
    sink = MemorySink()
    processor = EventProcessor(sink)
    ctx = RequestContext(
        source_ip="10.0.0.8",
        method="GET",
        path="/",
        query_params=MappingProxyType({}),
        headers=MappingProxyType({}),
        body="",
        timestamp=datetime.now(timezone.utc),
        request_id="req-2",
    )
    event = asyncio.run(processor.process(ctx, []))
    assert event is None
    assert sink.events == []


def test_processor_saves_port_scan_event():
    sink = MemorySink()
    processor = EventProcessor(sink)
    result = DetectionResult(
        detector="port_scan",
        category=AttackCategory.PORT_SCAN,
        severity=Severity.MEDIUM,
        confidence=0.8,
        reason="Source connected to 5 distinct decoy ports within 30s",
        evidence="ports=[2121, 2222, 3307, 8081, 9090]",
    )
    event = asyncio.run(processor.process_port_scan("10.0.0.9", result, port=2222))
    assert event.attack_category == AttackCategory.PORT_SCAN
    assert event.target == "tcp/2222"
    assert len(sink.events) == 1
