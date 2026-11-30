"""Group requests into sessions by IP and idle gap. Cookies are hashed, not stored."""

from __future__ import annotations

import hashlib
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from engine.core.config import EngineConfig
from engine.core.context import RequestContext

_DEFAULT_CONFIG = EngineConfig()


@dataclass
class SessionState:
    session_id: str
    source_ip: str
    last_seen: datetime
    request_count: int = 0
    paths: list[str] = field(default_factory=list)
    cookie_hash: str | None = None


class SessionAnalyzer:
    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        self._config = config
        self._sessions: dict[str, SessionState] = {}

    def process(self, context: RequestContext) -> str:
        cookie = context.headers.get("cookie") or context.headers.get("Cookie")
        cookie_hash = None
        if cookie and cookie != "[REDACTED]":
            cookie_hash = hashlib.sha256(cookie.encode("utf-8", "replace")).hexdigest()[:16]

        key = f"{context.source_ip}:{cookie_hash or 'anon'}"
        existing = self._sessions.get(key)
        idle = timedelta(seconds=self._config.session_idle_gap_seconds)
        if existing is None or context.timestamp - existing.last_seen > idle:
            if len(self._sessions) >= self._config.max_tracked_sources:
                oldest = min(self._sessions.items(), key=lambda item: item[1].last_seen)
                self._sessions.pop(oldest[0], None)
            existing = SessionState(
                session_id=str(uuid.uuid4()),
                source_ip=context.source_ip,
                last_seen=context.timestamp,
                cookie_hash=cookie_hash,
            )
            self._sessions[key] = existing

        existing.last_seen = context.timestamp
        existing.request_count += 1
        if len(existing.paths) < 50:
            existing.paths.append(context.path[:200])
        return existing.session_id
