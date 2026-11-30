"""Delete SecurityEvent rows older than the configured retention period."""

from __future__ import annotations

import argparse
import asyncio
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete

from backend.database.connection import AsyncSessionLocal, init_db
from backend.database.models import SecurityEventModel


async def prune(days: int) -> int:
    await init_db()
    cutoff = datetime.now(UTC) - timedelta(days=days)
    async with AsyncSessionLocal() as session:
        res = await session.execute(
            delete(SecurityEventModel).where(SecurityEventModel.created_at < cutoff)
        )
        await session.commit()
        return res.rowcount or 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Prune old honeypot events")
    parser.add_argument("--days", type=int, default=30, help="Retention period in days")
    args = parser.parse_args()
    deleted = asyncio.run(prune(args.days))
    print(f"Deleted {deleted} events older than {args.days} days.")


if __name__ == "__main__":
    main()
