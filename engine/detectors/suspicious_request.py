"""Detects suspicious or malformed HTTP request metadata. Always low confidence."""

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.base import BaseDetector
from engine.rules.signatures import ALLOWED_HTTP_METHODS, SCANNER_USER_AGENT_TOKENS

_DEFAULT_CONFIG = EngineConfig()
_WEAK_SIGNALS = frozenset({"missing_host", "scanner_user_agent"})
_MAX_CONFIDENCE = 0.6


def _has_control_chars(value: str) -> bool:
    return any((ord(ch) < 0x20 and ch not in "\t\r\n") or ord(ch) == 0x7F for ch in value)


class SuspiciousRequestDetector(BaseDetector):
    """Flags anomalous HTTP metadata with low severity and capped confidence.

    Stays silent when only a single weak signal (e.g. scanner User-Agent alone
    or missing Host alone) is observed.
    """

    name = "suspicious_request"
    category = AttackCategory.SUSPICIOUS_REQUEST
    description = "Flags malformed or scanner-like HTTP request metadata"

    def __init__(self, config: EngineConfig | None = None) -> None:
        super().__init__()
        self._config = config or _DEFAULT_CONFIG

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        signals: list[str] = []
        evidence_parts: list[str] = []

        method = (context.method or "").upper()
        if method and method not in ALLOWED_HTTP_METHODS:
            signals.append("unusual_method")
            evidence_parts.append(f"method={method}")

        lower_headers = {k.lower(): v for k, v in context.headers.items()}

        if not lower_headers.get("host", "").strip():
            signals.append("missing_host")
            evidence_parts.append("missing Host header")

        if len(context.path) > self._config.max_url_length:
            signals.append("oversized_url")
            evidence_parts.append(f"url_len={len(context.path)}")

        header_bytes = sum(len(k) + len(v) for k, v in context.headers.items())
        if (
            len(context.headers) > self._config.max_header_count
            or header_bytes > self._config.max_header_bytes
        ):
            signals.append("oversized_headers")
            evidence_parts.append(f"headers={len(context.headers)}/{header_bytes}B")

        if _has_control_chars(context.path) or any(
            _has_control_chars(k) or _has_control_chars(v) for k, v in context.headers.items()
        ):
            signals.append("control_characters")
            evidence_parts.append("control characters in request metadata")

        if "content-length" in lower_headers and "transfer-encoding" in lower_headers:
            signals.append("conflicting_cl_te")
            evidence_parts.append("both Content-Length and Transfer-Encoding present")

        user_agent = lower_headers.get("user-agent", "").lower()
        for token in SCANNER_USER_AGENT_TOKENS:
            if token in user_agent:
                signals.append("scanner_user_agent")
                evidence_parts.append(f"user-agent={token}")
                break

        # Hook for Phase 7: request_handler may attach parse_errors on context.
        parse_errors = getattr(context, "parse_errors", ())
        if parse_errors:
            signals.append("parse_errors")
            evidence_parts.append(f"parse_errors={len(parse_errors)}")

        if not signals:
            return []
        if len(signals) == 1 and signals[0] in _WEAK_SIGNALS:
            return []

        confidence = min(0.35 + 0.1 * len(signals), _MAX_CONFIDENCE)
        return [
            DetectionResult(
                detector=self.name,
                category=self.category,
                severity=Severity.LOW,
                confidence=round(confidence, 2),
                reason=f"Request matched suspicious metadata signals ({', '.join(signals)})",
                evidence="; ".join(evidence_parts)[:200],
            )
        ]
