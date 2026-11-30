"""Flags SQL injection patterns. Stateless, no I/O. Patterns only, never proof of success."""

from engine.core.detection import AttackCategory
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import SQLI_RULES


class SqlInjectionDetector(PatternDetector):
    name = "sql_injection"
    category = AttackCategory.SQL_INJECTION
    description = "Flags SQL injection patterns"
    label = "SQL injection"
    rules = SQLI_RULES