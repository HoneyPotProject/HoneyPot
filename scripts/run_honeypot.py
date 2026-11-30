"""Composition root for the independent honeypot engine process."""

from __future__ import annotations

import asyncio
import logging
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import settings
from backend.database.connection import AsyncSessionLocal, init_db
from backend.integration.engine_adapter import EngineAdapter
from engine.bootstrap import build_honeypot_stack
from engine.network.connection_monitor import ConnectionMonitor


async def main() -> None:
    logging.basicConfig(
        level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )
    await init_db()
    adapter = EngineAdapter(queue_size=settings.EVENT_QUEUE_SIZE)
    sink = adapter.start(AsyncSessionLocal)
    engine, server, processor = build_honeypot_stack(
        sink,
        settings.HONEYPOT_HOST,
        settings.HONEYPOT_PORT,
    )
    engine.running = True
    await server.start()
    monitor = None
    if settings.ENABLE_DECOY_PORTS:
        monitor = ConnectionMonitor(settings.HONEYPOT_HOST, processor)
        await monitor.start()
    logging.getLogger(__name__).info(
        "Honeypot listening on %s:%s",
        settings.HONEYPOT_HOST,
        settings.HONEYPOT_PORT,
    )
    try:
        while True:
            await asyncio.sleep(3600)
    except asyncio.CancelledError:
        pass
    finally:
        if monitor is not None:
            await monitor.stop()
        await server.stop()
        await adapter.stop()


if __name__ == "__main__":
    asyncio.run(main())
