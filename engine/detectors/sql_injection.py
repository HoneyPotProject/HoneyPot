"""SQL injection pattern detector. Reports suspicious patterns, never success."""

from __future__ import annotations

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.payloads import clip_evidence, iter_payloads
from engine.detectors.base import BaseDetector
from engine.rules.signatures import SQL_INJECTION_PATTERNS

_DEFAULT_CONFIG = EngineConfig()


class SQLInjectionDetector(BaseDetector):
    name = "sql_injection"
    category = AttackCategory.SQL_INJECTION
    description = "Flags SQL-like patterns in paths, query strings, and bodies"
    version = "1.0"

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        super().__init__()
        self._config = config

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        for payload in iter_payloads(context, self._config):
            for pattern in SQL_INJECTION_PATTERNS:
                match = pattern.search(payload)
                if match:
                    return [
                        DetectionResult(
                            detector=self.name,
                            category=self.category,
                            severity=Severity.HIGH,
                            confidence=0.82,
                            reason="Suspicious SQL-like pattern in request input",
                            evidence=clip_evidence(match.group(0)),
                        )
                    ]
        return []
