"""Abstract EventSink interface decoupling the engine from database storage."""

from abc import ABC, abstractmethod

from engine.events.event import SecurityEvent


class EventSink(ABC):
    """Persistence contract implemented by SQLite/backend in production and memory in tests."""

    @abstractmethod
    async def save(self, event: SecurityEvent) -> None:
        """Persist a single SecurityEvent."""
