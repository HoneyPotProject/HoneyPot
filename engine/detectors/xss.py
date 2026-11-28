"""Detects Cross-Site Scripting (XSS) patterns in normalized request inputs."""

import html
import re

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult
from engine.core.inspection import extract_inspectable_texts
from engine.detectors.base import BaseDetector
from engine.rules.signatures import XSS_RULES

_EVIDENCE_CONTEXT = 20
_MAX_EVIDENCE_LEN = 200


def _snippet(text: str, match: re.Match[str], location: str) -> str:
    start = max(0, match.start() - _EVIDENCE_CONTEXT)
    end = min(len(text), match.end() + _EVIDENCE_CONTEXT)
    fragment = text[start:end]
    return f"{location}: {fragment}"[:_MAX_EVIDENCE_LEN]


class XSSDetector(BaseDetector):
    """Flags HTML/JavaScript XSS patterns without executing input."""

    name = "xss"
    category = AttackCategory.XSS
    description = "Flags cross-site scripting (XSS) patterns in request inputs"

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        results: list[DetectionResult] = []
        seen: set[tuple[str, str]] = set()

        for item in extract_inspectable_texts(context):
            candidates = [item.text]
            unescaped = html.unescape(item.text)
            if unescaped != item.text:
                candidates.append(unescaped)

            for rule in XSS_RULES:
                rule_key = (item.location, rule.description)
                if rule_key in seen:
                    continue

                for candidate in candidates:
                    match = rule.pattern.search(candidate)
                    if match is not None:
                        seen.add(rule_key)
                        results.append(
                            DetectionResult(
                                detector=self.name,
                                category=self.category,
                                severity=rule.severity,
                                confidence=rule.confidence,
                                reason=f"Request matched an XSS pattern ({rule.description})",
                                evidence=_snippet(candidate, match, item.location),
                            )
                        )
                        break

        return results