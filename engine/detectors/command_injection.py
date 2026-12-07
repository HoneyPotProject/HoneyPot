"""Flags Command Injection attempts in requests. Stateless."""

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory
from engine.core.normalizer import normalize
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import COMMAND_INJECTION_RULES

_INSPECTED_HEADERS = frozenset(
    {
        "user-agent",
        "referer",
        "x-forwarded-for",
        "x-real-ip",
        "x-original-url",
        "x-rewrite-url",
        "forwarded",
    }
)


class CommandInjectionDetector(PatternDetector):
    name = "command_injection"
    category = AttackCategory.COMMAND_INJECTION
    description = (
        "Flags shell metacharacters, subshells, newline injections, Shellshock, "
        "reverse shells, and OS command payloads"
    )
    rules = COMMAND_INJECTION_RULES

    def _get_targets(self, context: RequestContext) -> list[str]:
        targets = super()._get_targets(context)
        for header_name, header_val in context.headers.items():
            if not header_val or header_val == "[REDACTED]":
                continue
            if header_name in _INSPECTED_HEADERS or header_name.startswith("x-"):
                targets.append(header_val)
        return targets

    def _normalize_target(self, target: str) -> str:
        # Preserve newlines so %0a/%0d command injection separators stay intact.
        return normalize(target, preserve_newlines=True)
