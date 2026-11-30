"""Stateful detector for repeated login attempts per source IP."""

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.normalizer import normalize
from engine.core.windows import SlidingWindowStore
from engine.detectors.base import BaseDetector

_LOGIN_PATHS = frozenset({"/login", "/signin", "/wp-login.php", "/admin/login", "/api/auth/login"})
_DEFAULT_CONFIG = EngineConfig()


class BruteForceDetector(BaseDetector):
    """Flags repeated POST attempts to decoy login endpoints within a time window."""

    name = "brute_force"
    category = AttackCategory.BRUTE_FORCE
    description = "Flags repeated login attempts per source IP in a sliding window"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self._config = config or _DEFAULT_CONFIG
        self._windows = SlidingWindowStore(
            max_sources=self._config.max_tracked_sources,
            max_entries_per_source=self._config.max_entries_per_source,
        )

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        if (context.method or "").upper() != "POST":
            return []
        path = normalize(context.path.split("?", 1)[0]).rstrip("/") or "/"
        if path not in _LOGIN_PATHS:
            return []

        now = context.timestamp.timestamp()
        self._windows.record(context.source_ip, path, now=now)
        attempts = self._windows.count(
            context.source_ip, self._config.brute_force_window_seconds, now=now
        )

        if attempts < self._config.brute_force_attempts:
            return []

        severity = (
            Severity.HIGH if attempts >= self._config.brute_force_attempts * 2 else Severity.MEDIUM
        )
        confidence = min(0.6 + 0.05 * (attempts - self._config.brute_force_attempts), 0.9)
        return [
            DetectionResult(
                detector=self.name,
                category=self.category,
                severity=severity,
                confidence=round(confidence, 2),
                reason=(
                    f"Source made {attempts} login attempts within "
                    f"{self._config.brute_force_window_seconds}s"
                ),
                evidence=f"{context.method} {path} (attempts={attempts})",
            )
        ]
