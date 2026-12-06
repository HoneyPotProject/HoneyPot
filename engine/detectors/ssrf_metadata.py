"""Detects SSRF protocol schemes, loopback webhook callbacks, and cloud IMDS probes."""

from engine.core.detection import AttackCategory
from engine.detectors.pattern_detector import PatternDetector
from engine.rules.signatures import SSRF_RULES


class SsrfCloudMetadataDetector(PatternDetector):
    """Flags SSRF / cloud instance metadata exploitation patterns."""

    name = "ssrf_cloud_metadata"
    category = AttackCategory.SUSPICIOUS_REQUEST
    description = "Detects cloud IMDS probing (169.254.169.254) and SSRF URL schemes"
    label = "SSRF / cloud metadata"
    rules = SSRF_RULES
