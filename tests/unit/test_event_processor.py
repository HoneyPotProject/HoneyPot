from datetime import datetime, timezone
from types import MappingProxyType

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


async def test_processor_merges_and_saves():
    sink = MemorySink()
    processor = EventProcessor(sink)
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
        DetectionResult("B", AttackCategory.SQL_INJECTION, Severity.HIGH, 0.9, "high", "q=1"),
    ]
    event = await processor.process(ctx, results, metadata={"behavior_score": 25})
    assert event is not None
    assert event.severity == Severity.HIGH
    assert event.attack_category == AttackCategory.SQL_INJECTION
    assert event.metadata == {"behavior_score": 25}
    assert sink.events


async def test_processor_skips_empty_results():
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
    event = await processor.process(ctx, [])
    assert event is None
    assert sink.events == []


async def test_processor_records_network_port_scan():
    sink = MemorySink()
    processor = EventProcessor(sink)
    res = DetectionResult(
        "port_scan",
        AttackCategory.PORT_SCAN,
        Severity.MEDIUM,
        0.75,
        "Scanned 5 decoy ports",
        "ports=[2121, 2222, 3307, 8081, 8443]",
    )
    event = await processor.process_network_result("10.0.0.9", res, port=8443)
    assert event.attack_category == AttackCategory.PORT_SCAN
    assert event.target == "tcp:8443"
    assert len(sink.events) == 1
