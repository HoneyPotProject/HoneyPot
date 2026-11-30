"""Command-injection pattern detector. Never executes input."""

from __future__ import annotations

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.payloads import clip_evidence, iter_payloads
from engine.detectors.base import BaseDetector
from engine.rules.signatures import COMMAND_SEPARATORS, COMMAND_WORDS

_DEFAULT_CONFIG = EngineConfig()


class CommandInjectionDetector(BaseDetector):
    name = "command_injection"
    category = AttackCategory.COMMAND_INJECTION
    description = "Flags shell separators combined with common command words"
    version = "1.0"

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        super().__init__()
        self._config = config

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        for payload in iter_payloads(context, self._config):
            has_separator = any(sep in payload for sep in COMMAND_SEPARATORS)
            command = COMMAND_WORDS.search(payload)
            if has_separator and command:
                return [
                    DetectionResult(
                        detector=self.name,
                        category=self.category,
                        severity=Severity.HIGH,
                        confidence=0.8,
                        reason="Shell separator combined with a command-like word",
                        evidence=clip_evidence(payload),
                    )
                ]
        return []
