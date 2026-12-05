# FastAPI application entry point with embedded/two-process engine support.

from __future__ import annotations

from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.api.routes import attackers, auth, detectors, events, health, statistics, system
from backend.api.websockets import events as ws_events
from backend.config import settings
from backend.database.connection import AsyncSessionLocal, init_db
from backend.integration.engine_adapter import EngineAdapter
from backend.middleware.rate_limit import RateLimitMiddleware
from backend.services.live_feed import LiveFeedPoller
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
from engine.server.http_server import HoneypotHTTPServer
from engine.server.request_handler import RequestHandler

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


def _build_detection_engine(cfg: EngineConfig | None = None) -> DetectionEngine:
    config = cfg or EngineConfig()
    eng = DetectionEngine()
    eng.register_detector(DirectoryEnumerationDetector())
    eng.register_detector(EndpointEnumerationDetector(config))
    eng.register_detector(SqlInjectionDetector())
    eng.register_detector(XSSDetector())
    eng.register_detector(PathTraversalDetector())
    eng.register_detector(CommandInjectionDetector())
    eng.register_detector(BruteForceDetector(config))
    eng.register_detector(SuspiciousRequestDetector(config))
    return eng


_engine_config = EngineConfig()
detection_engine = _build_detection_engine(_engine_config)
engine_adapter = EngineAdapter(queue_size=settings.EVENT_QUEUE_SIZE)
_honeypot_server: HoneypotHTTPServer | None = None
_connection_monitor: ConnectionMonitor | None = None
_live_feed = LiveFeedPoller(poll_interval_seconds=1.0)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _honeypot_server, _connection_monitor

    logger.info("=== Backend Starting ===")
    await init_db()
    await _live_feed.start()

    disable_embedded = os.getenv("HONEYPOT_DISABLE_EMBEDDED", "").lower() in ("1", "true", "yes")
    if not disable_embedded:
        sink = engine_adapter.start(AsyncSessionLocal)
        processor = EventProcessor(sink)
        handler = RequestHandler(detection_engine, processor, config=_engine_config)
        _honeypot_server = HoneypotHTTPServer(
            handler,
            host=settings.HONEYPOT_HOST,
            port=settings.HONEYPOT_PORT,
            config=_engine_config,
        )
        try:
            await _honeypot_server.start()
        except OSError as exc:
            logger.warning(
                "Honeypot listener could not bind %s:%d (%s) — API running in read-only/two-process mode.",
                settings.HONEYPOT_HOST,
                settings.HONEYPOT_PORT,
                exc,
            )
            _honeypot_server = None

        if settings.ENABLE_DECOY_PORTS and _honeypot_server is not None:
            _connection_monitor = ConnectionMonitor(
                ports=(2121, 2222, 3307, 8081, 8443),
                host=settings.HONEYPOT_HOST,
                processor=processor,
            )
            try:
                await _connection_monitor.start()
            except OSError as exc:
                logger.warning("Decoy port monitor could not bind: %s", exc)
                _connection_monitor = None

    logger.info("=== Backend Ready on port %d ===", settings.MANAGEMENT_PORT)
    try:
        yield
    finally:
        if _connection_monitor is not None:
            await _connection_monitor.stop()
            _connection_monitor = None
        if _honeypot_server is not None:
            await _honeypot_server.stop()
            _honeypot_server = None
        await engine_adapter.stop()
        await _live_feed.stop()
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

FRONTEND_DIST = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if (FRONTEND_DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
async def serve_spa(full_path: str):
    if full_path.startswith("api/") or full_path == "api" or full_path.startswith("ws/"):
        raise HTTPException(status_code=404, detail="Not found")
    index_file = FRONTEND_DIST / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)
    raise HTTPException(status_code=404, detail="Frontend build not found")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "backend.main:app",
        host=settings.MANAGEMENT_HOST,
        port=settings.MANAGEMENT_PORT,
        reload=False,
    )
