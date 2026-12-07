from __future__ import annotations

import asyncio
from datetime import UTC, datetime

import pytest

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, Severity
from engine.events.event import SecurityEvent
from engine.events.event_processor import EventProcessor
from engine.events.storage_interface import EventSink
from engine.network.connection_monitor import ConnectionMonitor
from engine.network.port_scan_detector import PortScanDetector


class _MemorySink(EventSink):
    def __init__(self) -> None:
        self.events: list[SecurityEvent] = []

    async def save(self, event: SecurityEvent) -> None:
        self.events.append(event)


def _http_ctx(ip: str = "198.51.100.25", method: str = "GET", path: str = "/") -> RequestContext:
    return RequestContext(
        source_ip=ip,
        method=method,
        path=path,
        query_params={},
        headers={"host": "localhost"},
        body="",
        timestamp=datetime.now(UTC),
        request_id="req-portscan-test",
    )


def test_default_config_has_enough_decoy_ports_for_threshold():
    cfg = EngineConfig()
    assert len(cfg.decoy_ports) >= cfg.port_scan_distinct_ports
    with pytest.raises(ValueError):
        EngineConfig(decoy_ports=(0, 2222))


def test_port_scan_detector_threshold_escalation_and_cooldown():
    cfg = EngineConfig(port_scan_distinct_ports=5, port_scan_window_seconds=30, port_scan_cooldown_seconds=30)
    detector = PortScanDetector(cfg)
    t0 = 1_000_000.0

    for idx, port in enumerate((2222, 2121, 3307, 8081)):
        assert detector.record_and_evaluate("203.0.113.5", port, timestamp=t0 + idx) == []

    # Fifth distinct port hits threshold
    results = detector.record_and_evaluate("203.0.113.5", 9090, timestamp=t0 + 4)
    assert len(results) == 1
    res = results[0]
    assert res.category == AttackCategory.PORT_SCAN
    assert res.severity == Severity.HIGH
    assert res.detector_name == "PortScanDetector"
    assert detector.detection_count == 1

    # Re-probing same ports inside cooldown does not spam duplicate events
    assert detector.record_and_evaluate("203.0.113.5", 2222, timestamp=t0 + 5) == []

    # After cooldown expires, scanning 10+ distinct ports in one window escalates to CRITICAL
    for idx, port in enumerate((21, 22, 23, 25, 80, 110, 143, 443, 3306, 5432)):
        detector.record_connection("203.0.113.5", port, timestamp=t0 + 35 + idx * 0.1)
    broad = detector.evaluate_ip("203.0.113.5", now=t0 + 36, respect_cooldown=True)
    assert len(broad) == 1
    assert broad[0].severity == Severity.CRITICAL
    assert broad[0].confidence == 0.95


def test_port_scan_detector_memory_bounds_and_pure_analyze():
    cfg = EngineConfig(
        port_scan_distinct_ports=5,
        max_tracked_sources=2,
        max_entries_per_source=5,
    )
    detector = PortScanDetector(cfg)

    # Unknown IP via analyze() must not leak empty entry into _port_attempts
    assert detector.analyze(_http_ctx("10.0.0.1")) == []
    assert "10.0.0.1" not in detector._port_attempts

    detector.record_connection("10.0.0.1", 2222)
    detector.record_connection("10.0.0.2", 2222)
    detector.record_connection("10.0.0.3", 2222)
    assert len(detector._port_attempts) == 2
    assert "10.0.0.1" not in detector._port_attempts


def test_port_scan_detects_http_connect_probing():
    cfg = EngineConfig(port_scan_distinct_ports=3)
    detector = PortScanDetector(cfg)
    assert detector.analyze(_http_ctx("198.51.100.7", method="CONNECT", path="target:22")) == []
    assert detector.analyze(_http_ctx("198.51.100.7", method="CONNECT", path="target:80")) == []
    hits = detector.analyze(_http_ctx("198.51.100.7", method="CONNECT", path="target:3306"))
    assert len(hits) == 1
    assert hits[0].category == AttackCategory.PORT_SCAN


@pytest.mark.asyncio
async def test_connection_monitor_emits_port_scan_event_on_tcp_sweep():
    cfg = EngineConfig(port_scan_distinct_ports=5, port_scan_window_seconds=30)
    detector = PortScanDetector(cfg)
    sink = _MemorySink()
    processor = EventProcessor(sink=sink)
    monitor = ConnectionMonitor(
        ports=[0, 0, 0, 0, 0],
        host="127.0.0.1",
        port_scan_detector=detector,
        processor=processor,
        config=cfg,
    )

    await monitor.start()
    try:
        assert monitor.running is True
        assert len(monitor.bound_ports) == 5

        for port in monitor.bound_ports:
            reader, writer = await asyncio.open_connection("127.0.0.1", port)
            writer.write(b"PROBE\r\n")
            await writer.drain()
            writer.close()
            await writer.wait_closed()

        for _ in range(20):
            if sink.events:
                break
            await asyncio.sleep(0.05)

        assert len(sink.events) == 1
        evt = sink.events[0]
        assert evt.attack_category == AttackCategory.PORT_SCAN
        assert evt.method == "TCP"
        assert evt.severity == Severity.HIGH
        assert "port_scan" in evt.detector_names
        assert detector.detection_count == 1
        assert monitor.connection_count == 5
    finally:
        await monitor.stop()
        assert monitor.running is False


@pytest.mark.asyncio
async def test_system_status_and_detector_toggle_endpoints(client, api_headers):
    status_res = await client.get("/api/system/status", headers=api_headers)
    assert status_res.status_code == 200
    status_body = status_res.json()
    assert status_body["honeypot_running"] is True
    assert status_body["engine_running"] is True
    assert "decoy_ports" in status_body
    assert len(status_body["decoy_ports"]) >= 5

    ps_res = await client.get("/api/detectors/port_scan", headers=api_headers)
    assert ps_res.status_code == 200
    assert ps_res.json()["mode"] == "stateful"
    assert ps_res.json()["details"]["distinct_ports_threshold"] >= 5

    ci_res = await client.get("/api/detectors/command_injection", headers=api_headers)
    assert ci_res.status_code == 200
    assert ci_res.json()["rule_count"] >= 9

    unauth_toggle = await client.patch("/api/detectors/port_scan", json={"enabled": False})
    assert unauth_toggle.status_code == 401

    off_res = await client.patch(
        "/api/detectors/port_scan",
        json={"enabled": False},
        headers=api_headers,
    )
    assert off_res.status_code == 200
    assert off_res.json()["enabled"] is False

    on_res = await client.patch(
        "/api/detectors/port_scan",
        json={"enabled": True},
        headers=api_headers,
    )
    assert on_res.status_code == 200
    assert on_res.json()["enabled"] is True


@pytest.mark.asyncio
async def test_e2e_command_injection_and_port_scan_persistence(client, api_headers):
    from backend.config import settings
    from backend.database.connection import AsyncSessionLocal
    from backend.main import engine_adapter, port_scan_detector
    from engine.events.event_processor import EventProcessor

    # 1. Command injection probe over decoy HTTP listener
    reader, writer = await asyncio.open_connection("127.0.0.1", settings.HONEYPOT_PORT)
    writer.write(
        b"GET /ping?host=127.0.0.1%0awhoami HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
    )
    await writer.drain()
    await reader.read(1024)
    writer.close()
    await writer.wait_closed()

    cmd_events = []
    for _ in range(20):
        await asyncio.sleep(0.1)
        res = await client.get("/api/events?attack_category=command_injection", headers=api_headers)
        assert res.status_code == 200
        if res.json()["events"]:
            cmd_events = res.json()["events"]
            break
    assert any("127.0.0.1\nwhoami" in e["path"] or "/ping" in e["path"] for e in cmd_events)

    # 2. Port sweep over ConnectionMonitor wired to EngineAdapter sink -> DB
    port_scan_detector._port_attempts.clear()
    port_scan_detector._last_alert.clear()
    sink = engine_adapter._sink or engine_adapter.start(AsyncSessionLocal)
    processor = EventProcessor(sink=sink)
    monitor = ConnectionMonitor(
        ports=[0, 0, 0, 0, 0],
        host="127.0.0.1",
        port_scan_detector=port_scan_detector,
        processor=processor,
        config=EngineConfig(),
    )
    await monitor.start()
    try:
        for p in monitor.bound_ports:
            r, w = await asyncio.open_connection("127.0.0.1", p)
            w.close()
            await w.wait_closed()

        ps_events = []
        for _ in range(25):
            await asyncio.sleep(0.1)
            res = await client.get("/api/events?attack_category=port_scan", headers=api_headers)
            assert res.status_code == 200
            if res.json()["events"]:
                ps_events = res.json()["events"]
                break
        assert ps_events
        assert ps_events[0]["attack_category"] == "port_scan"
        assert ps_events[0]["method"] == "TCP"
    finally:
        await monitor.stop()
