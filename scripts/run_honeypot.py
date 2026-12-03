"""Composition root for running the standalone Honeypot engine + HTTP listener."""

from __future__ import annotations

import asyncio
import logging
import signal

from backend.config import settings
from backend.database.connection import AsyncSessionLocal, init_db
from backend.integration.engine_adapter import EngineAdapter
from engine.analyzers.automation import AutomationAnalyzer
from engine.analyzers.behavior import BehaviorAnalyzer
from engine.analyzers.session_analyzer import SessionAnalyzer
from engine.core.config import EngineConfig
from engine.core.engine import DetectionEngine
from engine.detectors.brute_force import BruteForceDetector
from engine.detectors.command_injection import CommandInjectionDetector
from engine.detectors.directory_enum import DirectoryEnumerationDetector
from engine.detectors.endpoint_enum import EndpointEnumerationDetector
from engine.detectors.path_traversal import PathTraversalDetector
from engine.detectors.sql_injection import SqlInjectionDetector
from engine.detectors.suspicious_request import SuspiciousRequestDetector
from engine.detectors.xss import XSSDetector
from engine.events.event_processor import EventProcessor
from engine.network.connection_monitor import ConnectionMonitor
from engine.network.port_scan_detector import PortScanDetector
from engine.server.http_server import HoneypotHTTPServer
from engine.server.request_handler import RequestHandler

logger = logging.getLogger(__name__)


def build_engine(
    config: EngineConfig | None = None,
    port_scan_detector: PortScanDetector | None = None,
) -> DetectionEngine:
    cfg = config or EngineConfig()
    engine = DetectionEngine()
    engine.register_detector(DirectoryEnumerationDetector())
    engine.register_detector(EndpointEnumerationDetector(cfg))
    engine.register_detector(SqlInjectionDetector())
    engine.register_detector(XSSDetector())
    engine.register_detector(PathTraversalDetector())
    engine.register_detector(CommandInjectionDetector())
    engine.register_detector(BruteForceDetector(cfg))
    engine.register_detector(SuspiciousRequestDetector(cfg))
    engine.register_detector(port_scan_detector or PortScanDetector(cfg))
    return engine


async def main() -> None:
    logging.basicConfig(
        level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    await init_db()

    adapter = EngineAdapter(queue_size=settings.EVENT_QUEUE_SIZE)
    sink = adapter.start(AsyncSessionLocal)

    cfg = EngineConfig()
    port_scan_detector = PortScanDetector(cfg)
    engine = build_engine(cfg, port_scan_detector=port_scan_detector)
    processor = EventProcessor(
        sink,
        behavior_analyzer=BehaviorAnalyzer(cfg),
        automation_analyzer=AutomationAnalyzer(cfg),
        session_analyzer=SessionAnalyzer(cfg),
    )
    handler = RequestHandler(engine, processor, config=cfg)
    server = HoneypotHTTPServer(
        handler,
        host=settings.HONEYPOT_HOST,
        port=settings.HONEYPOT_PORT,
        config=cfg,
    )

    monitor: ConnectionMonitor | None = None
    if settings.ENABLE_DECOY_PORTS:
        monitor = ConnectionMonitor(
            ports=(2121, 2222, 3307, 8081),
            port_scan_detector=port_scan_detector,
            host=settings.HONEYPOT_HOST,
            processor=processor,
        )
        await monitor.start()

    await server.start()
    stop_event = asyncio.Event()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            pass

    try:
        await stop_event.wait()
    except (KeyboardInterrupt, asyncio.CancelledError):
        pass
    finally:
        await server.stop()
        if monitor is not None:
            await monitor.stop()
        await adapter.stop()


if __name__ == "__main__":
    asyncio.run(main())
