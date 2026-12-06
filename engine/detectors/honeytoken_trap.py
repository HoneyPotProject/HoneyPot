"""Detects attackers replaying planted decoy honeytokens or canary bait strings."""

from engine.core.detection import AttackCategory
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import HONEYTOKEN_RULES


class HoneytokenTrapDetector(PatternDetector):
    """Flags requests reusing planted AWS/token/repo canary credentials from decoys."""

    name = "honeytoken_canary"
    category = AttackCategory.SUSPICIOUS_REQUEST
    description = "Flags reuse of planted decoy honeytokens or canary AWS/service credentials"
    label = "planted canary bait"
    rules = HONEYTOKEN_RULES
