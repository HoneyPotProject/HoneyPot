"""Delete security events older than the requested retention window."""

from __future__ import annotations

import argparse
import asyncio
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from sqlalchemy import delete

from backend.database.connection import AsyncSessionLocal, init_db
from backend.database.models import AnalystAnnotationModel, SecurityEventModel


async def prune(days: int) -> int:
    await init_db()
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    async with AsyncSessionLocal() as session:
        await session.execute(
            delete(AnalystAnnotationModel).where(
                AnalystAnnotationModel.event_id.in_(
                    delete(SecurityEventModel)
                    .where(SecurityEventModel.timestamp < cutoff)
                    .returning(SecurityEventModel.event_id)
                    .scalar_subquery()
                )
            )
        )
        result = await session.execute(
            delete(SecurityEventModel).where(SecurityEventModel.timestamp < cutoff)
        )
        await session.commit()
        return result.rowcount or 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Prune old honeypot events")
    parser.add_argument("--days", type=int, default=30)
    args = parser.parse_args()
    deleted = asyncio.run(prune(args.days))
    print(f"deleted {deleted} events older than {args.days} days")


if __name__ == "__main__":
    main()
