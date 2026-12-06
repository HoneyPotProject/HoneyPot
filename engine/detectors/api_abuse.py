"""Detects JWT alg=none forgery, GraphQL introspection, prototype pollution, and proxy overrides."""

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import API_ABUSE_RULES

_BYPASS_HEADERS = (
    "x-original-url",
    "x-rewrite-url",
    "x-custom-ip-authorization",
)


class ApiAbuseAuthBypassDetector(PatternDetector):
    """Flags API authentication bypass, prototype pollution, and override headers."""

    name = "api_auth_bypass"
    category = AttackCategory.SUSPICIOUS_REQUEST
    description = "Detects JWT alg=none forgery, prototype pollution, GraphQL dumps, and proxy URL overrides"
    label = "API / auth bypass"
    rules = API_ABUSE_RULES

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        results = super().analyze(context)
        lower_headers = {k.lower(): v for k, v in context.headers.items()}
        for hdr in _BYPASS_HEADERS:
            if hdr in lower_headers:
                results.append(
                    DetectionResult(
                        detector=self.name,
                        category=self.category,
                        severity=Severity.HIGH,
                        confidence=0.86,
                        reason=f"Request included spoofed proxy override header ({hdr})",
                        evidence=f"header:{hdr}={lower_headers[hdr][:120]}",
                    )
                )
        return results
