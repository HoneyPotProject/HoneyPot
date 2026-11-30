"""Detects path traversal sequences and sensitive file targets. Stateless, no I/O."""

import re

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult
from engine.core.inspection import InspectedText, extract_inspectable_texts
from engine.core.normalizer import normalize
from engine.detectors.base import BaseDetector
from engine.rules.signatures import PATH_TRAVERSAL_RULES

_EVIDENCE_CONTEXT = 20
_MAX_EVIDENCE_LEN = 200
_MAX_CONFIDENCE = 0.95


def _snippet(text: str, match: re.Match[str], location: str) -> str:
    start = max(0, match.start() - _EVIDENCE_CONTEXT)
    end = min(len(text), match.end() + _EVIDENCE_CONTEXT)
    fragment = text[start:end]
    return f"{location}: {fragment}"[:_MAX_EVIDENCE_LEN]


class PathTraversalDetector(BaseDetector):
    """Flags directory escape sequences without resolving or accessing host paths."""

    name = "path_traversal"
    category = AttackCategory.PATH_TRAVERSAL
    description = "Flags path traversal sequences and sensitive OS file targets"

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        results: list[DetectionResult] = []
        seen: set[tuple[str, str]] = set()

        items = extract_inspectable_texts(context)
        for key in list(context.query_params.keys())[:50]:
            norm_key = normalize(key)
            if norm_key:
                items.append(InspectedText(location=f"query_name:{key}", text=norm_key))

        for item in items:
            for rule in PATH_TRAVERSAL_RULES:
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
                            reason=f"Request matched a path traversal pattern ({rule.description})",
                            evidence=_snippet(item.text, match, item.location),
                        )
                    )

        return results
