"""Abstract storage interface for security events.

The engine knows only this interface.
The backend provides a concrete implementation.
Tests provide an in-memory implementation.
"""

import abc

from engine.events.event import SecurityEvent


class EventSink(abc.ABC):
    @abc.abstractmethod
    async def save(self, event: SecurityEvent) -> None:
        """Persist or forward a security event.

        Must not raise exceptions that propagate to the detection engine.
        Must handle failures internally (log and continue).
        """
        raise NotImplementedError
