"""FastAPI application entry point and Honeypot Engine composition root."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import attackers, auth, detectors, events, health, statistics, system
from backend.api.websockets import events as ws_events
from backend.config import settings
from backend.database.connection import AsyncSessionLocal, init_db
from backend.integration.engine_adapter import EngineAdapter
from backend.middleware.rate_limit import RateLimitMiddleware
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
from engine.detectors.sql_injection import SQLInjectionDetector
from engine.detectors.suspicious_request import SuspiciousRequestDetector
from engine.detectors.xss import XSSDetector
from engine.events.event_processor import EventProcessor
from engine.network.connection_monitor import ConnectionMonitor
from engine.network.port_scan_detector import PortScanDetector
from engine.server.http_server import HoneypotHTTPServer
from engine.server.request_handler import RequestHandler

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# Global instances referenced by API routes
engine_config = EngineConfig()
detection_engine = DetectionEngine()
engine_adapter = EngineAdapter(queue_size=settings.EVENT_QUEUE_SIZE)

# Stateful Analyzers
behavior_analyzer = BehaviorAnalyzer()
automation_analyzer = AutomationAnalyzer()
session_analyzer = SessionAnalyzer(engine_config.session_idle_gap_seconds)
port_scan_detector = PortScanDetector(engine_config)

# Register core detectors
detection_engine.register_detector(DirectoryEnumerationDetector())
detection_engine.register_detector(SQLInjectionDetector())
detection_engine.register_detector(XSSDetector())
detection_engine.register_detector(PathTraversalDetector())
detection_engine.register_detector(CommandInjectionDetector())
detection_engine.register_detector(SuspiciousRequestDetector(engine_config))
detection_engine.register_detector(BruteForceDetector(engine_config))
detection_engine.register_detector(EndpointEnumerationDetector(engine_config))
detection_engine.register_detector(port_scan_detector)

_honeypot_server: HoneypotHTTPServer | None = None
_connection_monitor: ConnectionMonitor | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _honeypot_server, _connection_monitor
    logger.info("=== Backend Starting ===")

    # 1. Initialize SQLite Database Tables
    await init_db()

    # 2. Start the Engine Adapter (Queue & Worker task)
    sink = engine_adapter.start(AsyncSessionLocal)

    # 3. Create Event Processor
    processor = EventProcessor(
        sink=sink,
        behavior_analyzer=behavior_analyzer,
        automation_analyzer=automation_analyzer,
        session_analyzer=session_analyzer,
    )

    # 4. Create Request Handler & Decoy HTTP Server
    handler = RequestHandler(
        engine=detection_engine,
        processor=processor,
        config=engine_config,
    )

    _honeypot_server = HoneypotHTTPServer(
        host=settings.HONEYPOT_HOST,
        port=settings.HONEYPOT_PORT,
        handler=handler,
        config=engine_config,
    )

    # Start HTTP listener
    try:
        await _honeypot_server.start()
    except Exception as exc:
        logger.error("Failed to start honeypot HTTP server: %s", exc)

    # 5. Optional Decoy Port Monitor
    if settings.ENABLE_DECOY_PORTS:
        _connection_monitor = ConnectionMonitor(
            ports=settings.decoy_ports_list,
            host=settings.HONEYPOT_HOST,
            port_scan_detector=port_scan_detector,
            processor=processor,
            config=engine_config,
        )
        try:
            await _connection_monitor.start()
        except Exception as exc:
            logger.error("Failed to start decoy connection monitor: %s", exc)

    logger.info("=== Backend Ready on port %d ===", settings.MANAGEMENT_PORT)
    yield

    # Shutdown sequence
    logger.info("=== Backend Shutting Down ===")
    if _connection_monitor:
        await _connection_monitor.stop()
        _connection_monitor = None

    if _honeypot_server:
        await _honeypot_server.stop()
        _honeypot_server = None

    await engine_adapter.stop()
    logger.info("=== Shutdown complete ===")


app = FastAPI(
    title="Honeypot Management API",
    description="REST API and WebSocket for the Python Modular Honeypot",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

app.add_middleware(RateLimitMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-API-Key"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(events.router)
app.include_router(attackers.router)
app.include_router(statistics.router)
app.include_router(detectors.router)
app.include_router(system.router)
app.include_router(ws_events.router)


@app.get("/", tags=["Root"])
@app.get("/api", tags=["Root"])
async def root():
    return {
        "title": "Honeypot Management API",
        "status": "healthy",
        "docs_url": "/api/docs",
        "honeypot_port": settings.HONEYPOT_PORT,
    }


@app.get("/ws", tags=["WebSocket"])
@app.get("/ws/events", tags=["WebSocket"])
async def ws_info():
    return {
        "message": "WebSocket endpoint. Connect using WebSocket protocol: ws://127.0.0.1:8000/ws/events",
        "auth": "Pass ?api_key=YOUR_KEY or session cookie",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "backend.main:app",
        host=settings.MANAGEMENT_HOST,
        port=settings.MANAGEMENT_PORT,
        reload=False,
    )
