from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from backend.database.connection import Base
from backend.database.models import SecurityEventModel
from backend.services.event_service import EventService


@pytest.mark.asyncio
async def test_utc_datetime_preserves_utc_on_sqlite_roundtrip():
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    ist = timezone(timedelta(hours=5, minutes=30))
    local_dt = datetime(2026, 12, 1, 14, 30, 0, tzinfo=ist)

    async with session_factory() as session:
        session.add(
            SecurityEventModel(
                event_id="evt-utc-roundtrip",
                source_ip="127.0.0.1",
                timestamp=local_dt,
                attack_category="xss",
                severity="medium",
                confidence=0.8,
            )
        )
        await session.commit()

    async with session_factory() as session:
        row = (
            await session.execute(
                select(SecurityEventModel).where(SecurityEventModel.event_id == "evt-utc-roundtrip")
            )
        ).scalar_one()
        assert row.timestamp.tzinfo == timezone.utc
        assert row.timestamp == datetime(2026, 12, 1, 9, 0, 0, tzinfo=timezone.utc)

    await engine.dispose()


@pytest.mark.asyncio
async def test_event_service_broadcasts_utc_timestamp_for_naive_datetime(monkeypatch):
    engine = create_async_engine("sqlite+aiosqlite:///:memory:")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    broadcast_mock = AsyncMock()
    monkeypatch.setattr("backend.services.event_service.ws_manager.broadcast", broadcast_mock)

    naive_utc = datetime(2026, 12, 1, 9, 0, 0)
    async with session_factory() as session:
        service = EventService(session)
        ok = await service.persist_and_broadcast(
            {
                "event_id": "evt-ws-utc",
                "source_ip": "10.0.0.1",
                "timestamp": naive_utc,
                "attack_category": "sql_injection",
                "severity": "high",
                "confidence": 0.9,
            }
        )
        assert ok is True

    broadcast_mock.assert_awaited_once()
    payload = broadcast_mock.await_args.args[0]
    ts = datetime.fromisoformat(payload["data"]["timestamp"])
    assert ts.tzinfo == timezone.utc
    assert ts == datetime(2026, 12, 1, 9, 0, 0, tzinfo=timezone.utc)

    await engine.dispose()
