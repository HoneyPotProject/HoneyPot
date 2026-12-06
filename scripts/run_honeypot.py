"""Composition root for running the standalone Honeypot engine + HTTP listener."""

from __future__ import annotations

import asyncio
import json
import logging
import os
from pathlib import Path
import signal
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import settings
from backend.database.connection import AsyncSessionLocal, init_db
from backend.integration.engine_adapter import EngineAdapter
from backend.services.honeyport_store import get_config_mtime, load_honeyport_specs
from engine.core.config import EngineConfig
from engine.core.engine import DetectionEngine
from engine.core.factory import build_default_engine
from engine.events.event_processor import EventProcessor
from engine.network.connection_monitor import ConnectionMonitor
from engine.server.http_server import HoneypotHTTPServer
from engine.server.request_handler import RequestHandler

logger = logging.getLogger(__name__)
DECOY_PORTS = tuple(
    int(p.strip()) for p in os.getenv("DECOY_PORTS", "2121,2222,3307,8081,8443").split(",") if p.strip()
)
STATUS_FILE = ROOT / "data" / "runtime_status.json"


def build_engine(config: EngineConfig | None = None) -> DetectionEngine:
    return build_default_engine(config)


def _write_status(
    *,
    running: bool,
    server: HoneypotHTTPServer,
    monitor: ConnectionMonitor | None,
    adapter: EngineAdapter,
    engine: DetectionEngine,
) -> None:
    try:
        STATUS_FILE.parent.mkdir(parents=True, exist_ok=True)
        detector_counts = {d.name: d.detection_count for d in engine.detectors}
        detector_counts["port_scan"] = monitor.detection_count if monitor is not None else 0
        payload = {
            "updated_at": time.time(),
            "pid": os.getpid(),
            "honeypot_running": running and server.running,
            "honeypot_host": os.getenv("HONEYPOT_HOST", settings.HONEYPOT_HOST),
            "honeypot_port": int(os.getenv("HONEYPOT_PORT", str(settings.HONEYPOT_PORT))),
            "decoy_monitor_running": bool(running and monitor is not None and monitor.running),
            "decoy_ports": monitor.active_ports if monitor is not None else list(DECOY_PORTS),
            "honeyports": monitor.port_states if monitor is not None else [],
            "queue_depth": adapter.queue_depth,
            "queue_capacity": adapter.queue_capacity,
            "processed_events": adapter.processed_events,
            "dropped_events": adapter.dropped_events,
            "processing_errors": adapter.processing_errors,
            "last_processed_event": adapter.last_processed_event,
            "uptime_seconds": adapter.uptime_seconds,
            "detector_counts": detector_counts,
        }
        tmp = STATUS_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload), encoding="utf-8")
        tmp.replace(STATUS_FILE)
    except Exception as exc:
        logger.debug("Could not write runtime status heartbeat: %s", exc)


async def main() -> None:
    logging.basicConfig(
        level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    await init_db()

    adapter = EngineAdapter(queue_size=settings.EVENT_QUEUE_SIZE)
    sink = adapter.start(AsyncSessionLocal)

    cfg = EngineConfig()
    engine = build_engine(cfg)
    processor = EventProcessor(sink)
    handler = RequestHandler(engine, processor, config=cfg)
    server = HoneypotHTTPServer(
        handler,
        host=settings.HONEYPOT_HOST,
        port=settings.HONEYPOT_PORT,
        config=cfg,
    )

    monitor: ConnectionMonitor | None = None
    last_cfg_mtime = get_config_mtime()
    if settings.ENABLE_DECOY_PORTS:
        monitor = ConnectionMonitor(
            port_specs=load_honeyport_specs(),
            host=settings.HONEYPOT_HOST,
            processor=processor,
        )

    stop_event = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            pass

    hb_task: asyncio.Task | None = None

    async def _heartbeat_loop() -> None:
        nonlocal last_cfg_mtime
        while not stop_event.is_set():
            if monitor is not None:
                cur_mtime = get_config_mtime()
                if cur_mtime != last_cfg_mtime:
                    last_cfg_mtime = cur_mtime
                    try:
                        await monitor.sync_specs(load_honeyport_specs())
                    except Exception:
                        logger.exception("Failed dynamic HoneyPort sync")
            _write_status(
                running=True,
                server=server,
                monitor=monitor,
                adapter=adapter,
                engine=engine,
            )
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=1.0)
            except TimeoutError:
                pass

    try:
        if monitor is not None:
            await monitor.start()
        await server.start()
        hb_task = asyncio.create_task(_heartbeat_loop(), name="status-heartbeat")
        await stop_event.wait()
    except (KeyboardInterrupt, asyncio.CancelledError):
        pass
    finally:
        stop_event.set()
        if hb_task is not None:
            hb_task.cancel()
            try:
                await hb_task
            except asyncio.CancelledError:
                pass
        _write_status(
            running=False,
            server=server,
            monitor=monitor,
            adapter=adapter,
            engine=engine,
        )
        await server.stop()
        if monitor is not None:
            await monitor.stop()
        await adapter.stop()


if __name__ == "__main__":
    asyncio.run(main())
