"""Flags Path Traversal attempts in requests. Stateless."""

from engine.core.detection import AttackCategory
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import PATH_TRAVERSAL_RULES


class PathTraversalDetector(PatternDetector):
    name = "path_traversal"
    category = AttackCategory.PATH_TRAVERSAL
    description = "Flags path traversal and directory climbing patterns"
    rules = PATH_TRAVERSAL_RULES
