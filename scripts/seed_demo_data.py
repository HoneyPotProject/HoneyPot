"""Seed demo SecurityEvent rows into SQLite for local dashboard development."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
import uuid

from backend.database.connection import AsyncSessionLocal, init_db
from backend.database.models import SecurityEventModel, SourceObservationModel


async def seed() -> None:
    await init_db()
    now = datetime.now(UTC)
    samples = [
        ("192.0.2.10", "directory_enumeration", "high", 0.9, "GET", "/.env", "Matched environment file"),
        ("192.0.2.11", "sql_injection", "high", 0.85, "GET", "/search", "Matched UNION SELECT pattern"),
        ("192.0.2.12", "xss", "medium", 0.8, "GET", "/q", "Matched script tag pattern"),
        ("192.0.2.13", "path_traversal", "high", 0.85, "GET", "/static/../../etc/passwd", "Matched traversal segment"),
        ("192.0.2.14", "command_injection", "high", 0.85, "GET", "/run", "Matched shell operator + command"),
    ]
    async with AsyncSessionLocal() as session:
        for idx, (ip, cat, sev, conf, method, path, summary) in enumerate(samples):
            ts = now - timedelta(minutes=idx * 5)
            session.add(
                SecurityEventModel(
                    event_uid=str(uuid.uuid4()),
                    created_at=ts,
                    source_ip=ip,
                    attack_category=cat,
                    severity=sev,
                    confidence=conf,
                    method=method,
                    path=path,
                    target=path,
                    summary=summary,
                    request_id=f"demo-{idx}",
                )
            )
            existing = await session.get(SourceObservationModel, ip)
            if existing is None:
                session.add(
                    SourceObservationModel(
                        source_ip=ip,
                        first_seen=ts,
                        last_seen=ts,
                        total_requests=1,
                        total_events=1,
                        categories_seen=[cat],
                        latest_behavior_score=45,
                    )
                )
        await session.commit()
    print(f"Seeded {len(samples)} demo events.")


if __name__ == "__main__":
    asyncio.run(seed())
