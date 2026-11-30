"""Flags malformed, scanner, or unusual HTTP requests. Stateless."""

from __future__ import annotations

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.base import BaseDetector
from engine.rules.signatures import KNOWN_SCANNERS, UNUSUAL_METHODS


class SuspiciousRequestDetector(BaseDetector):
    name = "suspicious_request"
    category = AttackCategory.SUSPICIOUS_REQUEST
    description = "Flags requests with scanner signatures, unusual methods, or anomalous headers"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self.config = config or EngineConfig()

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        results: list[DetectionResult] = []

        # 1. Unusual HTTP Method
        if context.method in UNUSUAL_METHODS:
            results.append(
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.LOW,
                    confidence=0.6,
                    reason=f"Unusual HTTP method: {context.method}",
                    evidence=f"method={context.method}",
                )
            )

        # 2. Scanner User-Agent
        ua = context.headers.get("user-agent", "")
        if ua:
            for scanner_re in KNOWN_SCANNERS:
                if scanner_re.search(ua):
                    results.append(
                        DetectionResult(
                            detector=self.name,
                            category=self.category,
                            severity=Severity.MEDIUM,
                            confidence=0.8,
                            reason=f"Automated security scanner User-Agent detected",
                            evidence=f"user-agent={ua[:200]}",
                        )
                    )
                    break

        # 3. Missing Host header (HTTP/1.1 requires Host)
        if "host" not in context.headers:
            results.append(
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.LOW,
                    confidence=0.4,
                    reason="Missing Host header in HTTP request",
                    evidence="headers missing 'host'",
                )
            )

        # 4. Oversized URL / Path
        if len(context.path) > self.config.max_url_length:
            results.append(
                DetectionResult(
                    detector=self.name,
                    category=self.category,
                    severity=Severity.LOW,
                    confidence=0.5,
                    reason="Excessively long request path",
                    evidence=f"path_length={len(context.path)}",
                )
            )

        return results
