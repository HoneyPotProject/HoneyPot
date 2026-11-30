"""Stateful brute-force detector: repeated login posts from one IP."""

from __future__ import annotations

from engine.core.bounded_store import BoundedSourceStore
from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.normalizer import normalize
from engine.detectors.base import BaseDetector
from engine.rules.signatures import LOGIN_PATHS

_DEFAULT_CONFIG = EngineConfig()


class BruteForceDetector(BaseDetector):
    name = "brute_force"
    category = AttackCategory.BRUTE_FORCE
    description = "Flags repeated login attempts from one source IP"
    version = "1.0"

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        super().__init__()
        self._config = config
        self._store = BoundedSourceStore(config.max_tracked_sources, config.max_entries_per_source)

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        if context.method != "POST":
            return []
        path = normalize(context.path.split("?", 1)[0], self._config)
        path = path.rstrip("/") if path != "/" else path
        if path not in LOGIN_PATHS and not path.endswith("/login"):
            return []

        self._store.add(context.source_ip, context.timestamp, path)
        recent = self._store.window(
            context.source_ip,
            context.timestamp,
            self._config.brute_force_window_seconds,
        )
        if len(recent) >= self._config.brute_force_attempts:
            return [
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.MEDIUM,
                    confidence=0.72,
                    reason=(
                        f"{len(recent)} login posts in "
                        f"{self._config.brute_force_window_seconds}s"
                    ),
                    evidence=f"path={path} count={len(recent)}",
                )
            ]
        return []
