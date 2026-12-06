import asyncio

from engine.analyzers.client_profiler import profile_client
from engine.collectors.request_collector import build_context
from engine.core.config import EngineConfig
from engine.core.detection import AttackCategory
from engine.core.engine import DetectionEngine
from engine.detectors.directory_enum import DirectoryEnumerationDetector
from engine.events.event import SecurityEvent
from engine.events.event_processor import EventProcessor
from engine.events.storage_interface import EventSink
from engine.network.port_scan_detector import PortScanDetector
from engine.rules.mitre import get_mitre_info
from engine.server.request_handler import RequestHandler
from engine.server.response_simulator import ResponseSimulator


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


def test_mitre_mapping_and_decoy_lures():
    mitre = get_mitre_info(AttackCategory.SQL_INJECTION)
    assert mitre["technique_id"] == "T1190"
    assert mitre["tactic"] == "Initial Access"

    sim = ResponseSimulator()
    robots = sim.build_response("GET", "/robots.txt")
    assert robots.status_code == 200
    assert b"hp_decoy_sid" not in robots.to_bytes()
    assert "/admin/" in robots.body

    users = sim.build_response("GET", "/api/v1/users")
    assert users.status_code == 200
    assert "HONEYTOKEN_DECOY" in users.body

    login = sim.build_response("GET", "/wp-login.php")
    assert login.status_code == 200
    assert b"Set-Cookie: hp_decoy_sid=" in login.to_bytes()


def test_client_profiler_extracts_safe_hacker_details_without_passwords():
    ctx = build_context(
        source_ip="127.0.0.1",
        method="POST",
        target="/login?q=%2527%20UnIoN/**/SeLeCt",
        headers={
            "user-agent": "sqlmap/1.8",
            "x-forwarded-for": "198.51.100.77",
        },
        body=b"username=admin_ops&password=supersecretpassword",
    )
    meta = profile_client(ctx, raw_target="/login?q=%2527%20UnIoN/**/SeLeCt", automation_score=0.8)
    assert meta["client_tool_hint"] == "sqlmap"
    assert meta["attempted_username"] == "admin_ops"
    assert "supersecretpassword" not in str(meta)
    assert "double_url_encoding" in meta["obfuscation_techniques"]
    assert "sql_comment_obfuscation" in meta["obfuscation_techniques"]
    assert "mixed_case_evasion" in meta["obfuscation_techniques"]
    assert "missing_host" in meta["header_anomalies"]
    assert "proxy_headers_present" in meta["header_anomalies"]
    assert len(meta["payload_sha256"]) == 16
