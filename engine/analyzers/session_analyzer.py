"""Groups requests into logical attacker sessions."""

from __future__ import annotations

import hashlib
import time
import uuid
from typing import NamedTuple


class SessionInfo(NamedTuple):
    session_id: str
    last_seen: float
    request_count: int


class SessionAnalyzer:
    """Tracks sessions based on source IP and time idle gaps (default 30 mins)."""

    def __init__(self, idle_gap_seconds: int = 1800) -> None:
        self.idle_gap_seconds = idle_gap_seconds
        # session_key -> SessionInfo
        self._sessions: dict[str, SessionInfo] = {}

    def _make_key(self, ip: str, cookie: str) -> str:
        if cookie:
            h = hashlib.md5(cookie.encode("utf-8", errors="ignore")).hexdigest()[:8]
            return f"{ip}:{h}"
        return ip

    def process(self, ip: str, cookie: str = "") -> str:
        key = self._make_key(ip, cookie)
        now = time.time()

        if key in self._sessions:
            current = self._sessions[key]
            if now - current.last_seen < self.idle_gap_seconds:
                # Active session
                updated = SessionInfo(
                    session_id=current.session_id,
                    last_seen=now,
                    request_count=current.request_count + 1,
                )
                self._sessions[key] = updated
                return current.session_id

        # New session
        new_id = f"sess-{uuid.uuid4().hex[:12]}"
        self._sessions[key] = SessionInfo(session_id=new_id, last_seen=now, request_count=1)
        return new_id
