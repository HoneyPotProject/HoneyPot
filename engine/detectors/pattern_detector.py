"""Shared base class for regex-based pattern detectors (SQLi, etc.)."""

import re

from engine.core.context import RequestContext
from engine.core.detection import DetectionResult
from engine.core.inspection import extract_inspectable_texts
from engine.detectors.base import BaseDetector
from engine.rules.signatures import PatternRule

_EVIDENCE_CONTEXT = 30
_MAX_EVIDENCE_LEN = 200
_MAX_CONFIDENCE = 0.95


def _snippet(text: str, match: re.Match[str], location: str) -> str:
    start = max(0, match.start() - _EVIDENCE_CONTEXT)
    end = min(len(text), match.end() + _EVIDENCE_CONTEXT)
    fragment = text[start:end]
    return f"{location}: {fragment}"[:_MAX_EVIDENCE_LEN]


class PatternDetector(BaseDetector):
    """Base detector that evaluates a tuple of PatternRule against inspectable values."""

    label: str = "suspicious"
    rules: tuple[PatternRule, ...] = ()

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        results: list[DetectionResult] = []
        matched_rules: set[str] = set()

        for item in extract_inspectable_texts(context):
            for rule in self.rules:
                if rule.name in matched_rules:
                    continue
                match = rule.pattern.search(item.text)
                if match is not None:
                    matched_rules.add(rule.name)
                    results.append(
                        DetectionResult(
                            detector=self.name,
                            category=self.category,
                            severity=rule.severity,
                            confidence=min(rule.confidence, _MAX_CONFIDENCE),
                            reason=(
                                f"Request matched a {self.label} pattern "
                                f"({rule.description}) in {item.location}"
                            ),
                            evidence=_snippet(item.text, match, item.location),
                        )
                    )

        return results
