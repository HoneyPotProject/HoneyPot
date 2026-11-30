"""Detects shell command injection patterns without ever executing input."""

import re

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult
from engine.core.inspection import extract_inspectable_texts
from engine.detectors.base import BaseDetector
from engine.rules.signatures import COMMAND_INJECTION_RULES

_EVIDENCE_CONTEXT = 20
_MAX_EVIDENCE_LEN = 200
_MAX_CONFIDENCE = 0.9


def _snippet(text: str, match: re.Match[str], location: str) -> str:
    start = max(0, match.start() - _EVIDENCE_CONTEXT)
    end = min(len(text), match.end() + _EVIDENCE_CONTEXT)
    fragment = text[start:end]
    return f"{location}: {fragment}"[:_MAX_EVIDENCE_LEN]


class CommandInjectionDetector(BaseDetector):
    """Flags shell operators combined with command words or idioms."""

    name = "command_injection"
    category = AttackCategory.COMMAND_INJECTION
    description = "Flags shell command injection operators and idioms"

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        results: list[DetectionResult] = []
        seen: set[tuple[str, str]] = set()

        for item in extract_inspectable_texts(context):
            for rule in COMMAND_INJECTION_RULES:
                rule_key = (item.location, rule.name)
                if rule_key in seen:
                    continue
                match = rule.pattern.search(item.text)
                if match is not None:
                    seen.add(rule_key)
                    results.append(
                        DetectionResult(
                            detector=self.name,
                            category=self.category,
                            severity=rule.severity,
                            confidence=min(rule.confidence, _MAX_CONFIDENCE),
                            reason=(
                                f"Request matched a command injection pattern ({rule.description})"
                            ),
                            evidence=_snippet(item.text, match, item.location),
                        )
                    )

        return results
