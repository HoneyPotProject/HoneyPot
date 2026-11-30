"""Low-confidence metadata detector for malformed or scanner-like requests."""

from __future__ import annotations

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.base import BaseDetector
from engine.rules.signatures import SCANNER_USER_AGENTS, UNUSUAL_METHODS

_DEFAULT_CONFIG = EngineConfig()
_CONTROL_CHARS = set(chr(i) for i in range(32) if i not in (9, 10, 13))


class SuspiciousRequestDetector(BaseDetector):
    name = "suspicious_request"
    category = AttackCategory.SUSPICIOUS_REQUEST
    description = "Flags odd methods, missing headers, scanners, and oversized requests"
    version = "1.0"

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        super().__init__()
        self._config = config

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        results: list[DetectionResult] = []
        headers = {k.lower(): v for k, v in context.headers.items()}

        if "host" not in headers:
            results.append(self._result("Missing Host header", "host-header", 0.45))

        if context.method in UNUSUAL_METHODS:
            results.append(
                self._result(
                    f"Unusual HTTP method {context.method}",
                    f"method={context.method}",
                    0.55,
                )
            )

        if context.method == "PATCH" and not (context.body or "").strip():
            results.append(self._result("PATCH request with empty body", "patch-empty", 0.4))

        ua = headers.get("user-agent", "").lower()
        for marker in SCANNER_USER_AGENTS:
            if marker in ua:
                results.append(
                    self._result(
                        "User-Agent matches a known scanner token",
                        f"ua={marker}",
                        0.5,
                    )
                )
                break

        for key, value in headers.items():
            if len(value) > self._config.max_header_bytes:
                results.append(
                    self._result("Oversized header value", f"header={key[:40]}", 0.5)
                )
                break
            if any(ch in _CONTROL_CHARS for ch in value):
                results.append(
                    self._result("Control characters in a header value", f"header={key[:40]}", 0.55)
                )
                break

        url_len = len(context.path) + sum(len(k) + len(v) + 1 for k, v in context.query_params.items())
        if url_len > self._config.max_url_length:
            results.append(self._result("Request URL exceeds configured length", f"len={url_len}", 0.5))

        return results[:3]

    def _result(self, reason: str, evidence: str, confidence: float) -> DetectionResult:
        return DetectionResult(
            detector=self.name,
            category=self.category,
            severity=Severity.LOW,
            confidence=confidence,
            reason=reason,
            evidence=evidence,
        )
