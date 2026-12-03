"""Background DB-polling task for cross-process WebSocket live event streaming."""

from __future__ import annotations

import asyncio
import json
import logging

from sqlalchemy import func, select

from backend.database.connection import AsyncSessionLocal
from backend.database.models import SecurityEventModel, ensure_utc
from backend.services.ws_manager import ws_manager

logger = logging.getLogger(__name__)


async def _get_latest_event_id() -> int:
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(func.max(SecurityEventModel.id)))
        return result.scalar_one_or_none() or 0


async def _fetch_events_after(last_id: int) -> list[SecurityEventModel]:
    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(SecurityEventModel)
            .where(SecurityEventModel.id > last_id)
            .order_by(SecurityEventModel.id.asc())
            .limit(100)
        )
        return list(result.scalars().all())


def _to_ws_payload(row: SecurityEventModel) -> dict:
    return {
        "type": "security_event",
        "data": {
            "event_id": row.event_id,
            "source_ip": row.source_ip,
            "timestamp": ensure_utc(row.timestamp).isoformat(),
            "attack_category": row.attack_category,
            "severity": row.severity,
            "confidence": row.confidence,
            "target": row.target,
            "method": row.method,
            "path": row.path,
            "detector_names": json.loads(row.detector_names or "[]"),
            "detection_reasons": json.loads(row.detection_reasons or "[]"),
        },
    }


async def poll_live_feed(poll_interval: float = 1.0) -> None:
    """Poll SQLite for newly persisted events and broadcast them to WebSocket clients."""
    last_id = 0
    try:
        last_id = await _get_latest_event_id()
    except Exception as exc:
        logger.warning("Live feed initial cursor lookup failed: %s", exc)

    while True:
        try:
            await asyncio.sleep(poll_interval)
            rows = await _fetch_events_after(last_id)
            for row in rows:
                last_id = max(last_id, row.id)
                if not ws_manager.has_broadcast(row.event_id):
                    await ws_manager.broadcast(_to_ws_payload(row))
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning("Live feed poll iteration failed: %s", exc)
