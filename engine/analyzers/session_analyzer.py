"""Groups requests into per-source sessions using an idle-gap threshold."""

from dataclasses import dataclass

from engine.core.config import EngineConfig

_DEFAULT_CONFIG = EngineConfig()


@dataclass
class SessionState:
    source_ip: str
    started_at: float
    last_activity: float
    request_count: int = 1


class SessionAnalyzer:
    """Tracks active sessions per source IP with bounded capacity."""

    def __init__(self, config: EngineConfig | None = None) -> None:
        self._config = config or _DEFAULT_CONFIG
        self._sessions: dict[str, SessionState] = {}

    def record(self, source_ip: str, timestamp: float) -> SessionState:
        existing = self._sessions.get(source_ip)
        if existing is None or (timestamp - existing.last_activity) > self._config.session_idle_gap_seconds:
            if len(self._sessions) >= self._config.max_tracked_sources:
                oldest = min(self._sessions, key=lambda k: self._sessions[k].last_activity)
                del self._sessions[oldest]
            state = SessionState(source_ip=source_ip, started_at=timestamp, last_activity=timestamp)
            self._sessions[source_ip] = state
            return state

        existing.last_activity = timestamp
        existing.request_count += 1
        return existing
