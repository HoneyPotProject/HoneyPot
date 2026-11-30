# FastAPI application entry point. Starts the management API and local engine.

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
from engine.bootstrap import build_honeypot_stack
from engine.core.engine import DetectionEngine
from engine.network.connection_monitor import ConnectionMonitor

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

detection_engine = DetectionEngine()
engine_adapter = EngineAdapter(queue_size=settings.EVENT_QUEUE_SIZE)
_honeypot_server = None
_connection_monitor = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _honeypot_server, _connection_monitor, detection_engine

    logger.info("=== Backend Starting ===")
    await init_db()

    sink = engine_adapter.start(AsyncSessionLocal)
    engine, server, processor = build_honeypot_stack(
        sink,
        settings.HONEYPOT_HOST,
        settings.HONEYPOT_PORT,
    )
    detection_engine = engine
    detection_engine.running = True
    await server.start()
    _honeypot_server = server

    if settings.ENABLE_DECOY_PORTS:
        _connection_monitor = ConnectionMonitor(settings.HONEYPOT_HOST, processor)
        await _connection_monitor.start()

    logger.info("=== Backend Ready on port %d ===", settings.MANAGEMENT_PORT)
    yield

    if _connection_monitor is not None:
        await _connection_monitor.stop()
    if _honeypot_server is not None:
        await _honeypot_server.stop()
    await engine_adapter.stop()
    detection_engine.running = False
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


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "backend.main:app",
        host=settings.MANAGEMENT_HOST,
        port=settings.MANAGEMENT_PORT,
        reload=False,
    )
