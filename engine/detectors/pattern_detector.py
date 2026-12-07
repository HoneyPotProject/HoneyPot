"""Base class for pattern-matching detectors (SQLi, XSS, Path Traversal, Command Injection)."""

from __future__ import annotations

from typing import Sequence

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult
from engine.core.normalizer import normalize
from engine.detectors.base import BaseDetector
from engine.rules.signatures import PatternRule


class PatternDetector(BaseDetector):
    """Inspects path, query parameters, and body against a set of regex pattern rules."""

    rules: Sequence[PatternRule] = ()

    def _get_targets(self, context: RequestContext) -> list[str]:
        """Extract all untrusted text targets from the request."""
        targets = [context.path]

        # Add query param keys and values
        for k, v in context.query_params.items():
            if k != "[REDACTED]":
                targets.append(k)
            if v != "[REDACTED]":
                targets.append(v)

        # Add body if present
        if context.body:
            targets.append(context.body)

        return targets

    def _normalize_target(self, target: str) -> str:
        """Normalize a raw target string prior to signature matching."""
        return normalize(target)

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        raw_targets = self._get_targets(context)
        # Normalize each target to defeat encoding tricks
        normalized_targets = [self._normalize_target(t) for t in raw_targets if t]

        results: list[DetectionResult] = []
        seen_rules: set[str] = set()

        for target in normalized_targets:
            for rule in self.rules:
                if rule.name in seen_rules:
                    continue
                match = rule.pattern.search(target)
                if match:
                    seen_rules.add(rule.name)
                    # Evidence is truncated
                    matched_text = match.group(0)[:200]
                    results.append(
                        DetectionResult(
                            detector=self.name,
                            category=self.category,
                            severity=rule.severity,
                            confidence=rule.confidence,
                            reason=f"Matched {rule.description} pattern ({rule.name})",
                            evidence=f"match='{matched_text}' in '{target[:100]}'",
                        )
                    )

        return results
