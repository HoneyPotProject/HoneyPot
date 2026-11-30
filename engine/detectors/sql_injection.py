"""Flags SQL injection patterns in requests. Stateless."""

from engine.core.detection import AttackCategory
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import SQLI_RULES


class SQLInjectionDetector(PatternDetector):
    name = "sql_injection"
    category = AttackCategory.SQL_INJECTION
    description = "Flags SQL injection patterns"
    rules = SQLI_RULES


# Alias for backwards compatibility
SqlInjectionDetector = SQLInjectionDetector
