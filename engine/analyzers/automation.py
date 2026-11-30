"""Estimates automation likelihood from request rate and timing regularity."""

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.windows import SlidingWindowStore

_DEFAULT_CONFIG = EngineConfig()


class AutomationAnalyzer:
    """Scores automation likelihood (0.0-1.0) from timing and rate, never UA alone."""

    def __init__(self, config: EngineConfig | None = None) -> None:
        self._config = config or _DEFAULT_CONFIG
        self._timestamps = SlidingWindowStore(
            max_sources=self._config.max_tracked_sources,
            max_entries_per_source=self._config.max_entries_per_source,
        )

    def score(self, context: RequestContext) -> float:
        now = context.timestamp.timestamp()
        self._timestamps.record(context.source_ip, now, now=now)
        times = self._timestamps.entries(context.source_ip, 300, now=now)
        if len(times) < 3:
            return 0.0

        score = 0.0
        if len(times) >= 15:
            score += 0.4
        elif len(times) >= 6:
            score += 0.2

        deltas = [times[i] - times[i - 1] for i in range(1, len(times))]
        if deltas:
            avg = sum(deltas) / len(deltas)
            if avg > 0:
                variance = sum((d - avg) ** 2 for d in deltas) / len(deltas)
                if variance < 0.05:
                    score += 0.4

        return round(min(score, 1.0), 2)
