# Background task that polls SQLite for new SecurityEvent rows written by
# an external honeypot process and broadcasts them over WebSocket.

from __future__ import annotations

import asyncio
import json
import logging

from sqlalchemy import func, select

from backend.database.connection import AsyncSessionLocal
from backend.database.models import SecurityEventModel
from backend.services.ws_manager import ws_manager

logger = logging.getLogger(__name__)


class LiveFeedPoller:
    """Polls SQLite for newly persisted security events and pushes them to WS clients."""

    def __init__(self, poll_interval_seconds: float = 1.0) -> None:
        self._interval = poll_interval_seconds
        self._task: asyncio.Task | None = None
        self._last_id: int = 0

    async def start(self) -> None:
        try:
            async with AsyncSessionLocal() as session:
                max_id = (await session.execute(select(func.max(SecurityEventModel.id)))).scalar()
                self._last_id = int(max_id or 0)
        except Exception as exc:
            logger.debug("LiveFeedPoller initial max(id) lookup failed: %s", exc)
            self._last_id = 0

        self._task = asyncio.create_task(self._poll_loop(), name="live-feed-poller")
        logger.info("LiveFeedPoller started (last_id=%d).", self._last_id)

    async def stop(self) -> None:
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def poll_once(self) -> int:
        """Fetch rows with id > self._last_id and broadcast unseen events."""
        async with AsyncSessionLocal() as session:
            result = await session.execute(
                select(SecurityEventModel)
                .where(SecurityEventModel.id > self._last_id)
                .order_by(SecurityEventModel.id.asc())
                .limit(100)
            )
            rows = result.scalars().all()

        pushed = 0
        for row in rows:
            self._last_id = max(self._last_id, int(row.id))
            if ws_manager.was_recently_broadcast(row.event_id):
                continue
            payload = {
                "type": "security_event",
                "data": {
                    "event_id": row.event_id,
                    "source_ip": row.source_ip,
                    "timestamp": row.timestamp.isoformat() if row.timestamp else "",
                    "attack_category": row.attack_category,
                    "severity": row.severity,
                    "confidence": row.confidence,
                    "target": row.target,
                    "method": row.method,
                    "path": row.path,
                    "detector_names": json.loads(row.detector_names or "[]"),
                    "detection_reasons": json.loads(row.detection_reasons or "[]"),
                    "metadata": json.loads(row.metadata_json or "{}"),
                },
            }
            await ws_manager.broadcast(payload)
            pushed += 1
        return pushed

    async def _poll_loop(self) -> None:
        while True:
            try:
                await asyncio.sleep(self._interval)
                if ws_manager.connection_count > 0:
                    await self.poll_once()
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.warning("LiveFeedPoller cycle error: %s", exc)
