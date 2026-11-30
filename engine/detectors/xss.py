"""Cross-site scripting pattern detector."""

from __future__ import annotations

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.payloads import clip_evidence, iter_payloads
from engine.detectors.base import BaseDetector
from engine.rules.signatures import XSS_PATTERNS

_DEFAULT_CONFIG = EngineConfig()


class XSSDetector(BaseDetector):
    name = "xss"
    category = AttackCategory.XSS
    description = "Flags script, event-handler, and javascript: URL patterns"
    version = "1.0"

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        super().__init__()
        self._config = config

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        for payload in iter_payloads(context, self._config):
            for pattern in XSS_PATTERNS:
                match = pattern.search(payload)
                if match:
                    return [
                        DetectionResult(
                            detector=self.name,
                            category=self.category,
                            severity=Severity.MEDIUM,
                            confidence=0.78,
                            reason="Suspicious HTML/script injection pattern",
                            evidence=clip_evidence(match.group(0)),
                        )
                    ]
        return []
