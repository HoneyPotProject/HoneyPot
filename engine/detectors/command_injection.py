"""Flags Command Injection attempts in requests. Stateless."""

from engine.core.detection import AttackCategory
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import COMMAND_INJECTION_RULES


class CommandInjectionDetector(PatternDetector):
    name = "command_injection"
    category = AttackCategory.COMMAND_INJECTION
    description = "Flags shell metacharacters combined with system command names"
    rules = COMMAND_INJECTION_RULES
