"""Stateful detector that flags brute force authentication attempts."""

from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Deque

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.base import BaseDetector

_LOGIN_PATHS = frozenset(
    {"/login", "/login/", "/wp-login.php", "/admin/login", "/api/auth/login", "/auth", "/signin"}
)


class BruteForceDetector(BaseDetector):
    name = "brute_force"
    category = AttackCategory.BRUTE_FORCE
    description = "Flags repeated login attempts from the same source IP in a sliding time window"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self.config = config or EngineConfig()
        # IP -> deque of timestamps
        self._history: dict[str, Deque[float]] = defaultdict(deque)

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        # Only check POST requests to login-like endpoints
        if context.method != "POST":
            return []

        path = context.path.lower().rstrip("/") or "/"
        if path not in _LOGIN_PATHS and not any(p in path for p in ("/login", "signin")):
            return []

        now = time.time()
        ip = context.source_ip
        dq = self._history[ip]

        # Prune old timestamps
        cutoff = now - self.config.brute_force_window_seconds
        while dq and dq[0] < cutoff:
            dq.popleft()

        dq.append(now)

        # Bounded memory: keep track of max_tracked_sources
        if len(self._history) > self.config.max_tracked_sources:
            # Evict first key
            first_key = next(iter(self._history))
            del self._history[first_key]

        if len(dq) >= self.config.brute_force_attempts:
            return [
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.MEDIUM,
                    confidence=0.85,
                    reason=(
                        f"Repeated login attempts: {len(dq)} attempts in "
                        f"{self.config.brute_force_window_seconds}s"
                    ),
                    evidence=f"source_ip={ip} attempts={len(dq)} target={path}",
                )
            ]

        return []
