import asyncio

from engine.core.config import EngineConfig
from engine.core.detection import AttackCategory
from engine.core.engine import DetectionEngine
from engine.detectors.directory_enum import DirectoryEnumerationDetector
from engine.events.event import SecurityEvent
from engine.events.event_processor import EventProcessor
from engine.events.storage_interface import EventSink
from engine.network.port_scan_detector import PortScanDetector
from engine.server.request_handler import RequestHandler


class _InMemorySink(EventSink):
    def __init__(self) -> None:
        self.events: list[SecurityEvent] = []

    async def save(self, event: SecurityEvent) -> None:
        self.events.append(event)


def test_request_handler_processes_probe_and_returns_http_response():
    sink = _InMemorySink()
    engine = DetectionEngine()
    engine.register_detector(DirectoryEnumerationDetector())
    handler = RequestHandler(engine, EventProcessor(sink))

    raw = b"GET /.env HTTP/1.1\r\nHost: localhost\r\n\r\n"
    response = asyncio.run(handler.handle(raw, "127.0.0.1"))

    assert response.startswith(b"HTTP/1.1 403 Forbidden")
    assert len(sink.events) == 1
    assert sink.events[0].attack_category == AttackCategory.DIRECTORY_ENUMERATION


def test_port_scan_detector_flags_distinct_ports():
    detector = PortScanDetector(EngineConfig(port_scan_distinct_ports=3, port_scan_window_seconds=30))

    assert detector.record_connection("10.0.0.9", 2222, now=1.0) is None
    assert detector.record_connection("10.0.0.9", 2121, now=2.0) is None
    res = detector.record_connection("10.0.0.9", 3307, now=3.0)

    assert res is not None
    assert res.category == AttackCategory.PORT_SCAN
    assert detector.detection_count == 1


def test_port_scan_detector_registers_with_engine():
    engine = DetectionEngine()
    detector = PortScanDetector()
    engine.register_detector(detector)
    assert engine.running is True
    assert engine.get_detector("port_scan") is detector
