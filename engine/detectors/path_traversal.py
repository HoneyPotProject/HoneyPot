"""Path traversal detector. Matches ../ and encoded variants after normalization."""

from __future__ import annotations

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.normalizer import normalize
from engine.core.payloads import clip_evidence, iter_payloads
from engine.detectors.base import BaseDetector
from engine.rules.signatures import PATH_TRAVERSAL_PATTERNS

_DEFAULT_CONFIG = EngineConfig()


class PathTraversalDetector(BaseDetector):
    name = "path_traversal"
    category = AttackCategory.PATH_TRAVERSAL
    description = "Flags directory traversal sequences and sensitive OS paths"
    version = "1.0"

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        super().__init__()
        self._config = config

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        candidates = [normalize(context.path, self._config), *iter_payloads(context, self._config)]
        seen: set[str] = set()
        for payload in candidates:
            if payload in seen:
                continue
            seen.add(payload)
            for pattern in PATH_TRAVERSAL_PATTERNS:
                match = pattern.search(payload)
                if match:
                    return [
                        DetectionResult(
                            detector=self.name,
                            category=self.category,
                            severity=Severity.HIGH,
                            confidence=0.86,
                            reason="Path traversal or sensitive file path pattern",
                            evidence=clip_evidence(match.group(0)),
                        )
                    ]
        return []
