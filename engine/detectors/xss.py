"""Flags Cross-Site Scripting (XSS) patterns in requests. Stateless."""

from engine.core.detection import AttackCategory
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import XSS_RULES


class XSSDetector(PatternDetector):
    name = "xss"
    category = AttackCategory.XSS
    description = "Flags cross-site scripting attempts"
    rules = XSS_RULES
