"""Shared factory to construct the full HoneyGrid DetectionEngine."""

from __future__ import annotations

from engine.core.config import EngineConfig
from engine.core.engine import DetectionEngine
from engine.detectors.api_abuse import ApiAbuseAuthBypassDetector
from engine.detectors.brute_force import BruteForceDetector
from engine.detectors.command_injection import CommandInjectionDetector
from engine.detectors.directory_enum import DirectoryEnumerationDetector
from engine.detectors.endpoint_enum import EndpointEnumerationDetector
from engine.detectors.honeytoken_trap import HoneytokenTrapDetector
from engine.detectors.path_traversal import PathTraversalDetector
from engine.detectors.sql_injection import SqlInjectionDetector
from engine.detectors.ssrf_metadata import SsrfCloudMetadataDetector
from engine.detectors.ssti_exploit import TemplateSstiExploitDetector
from engine.detectors.suspicious_request import SuspiciousRequestDetector
from engine.detectors.xss import XSSDetector


def build_default_engine(config: EngineConfig | None = None) -> DetectionEngine:
    """Register all 12 HTTP detectors (standard + advanced cloud/SSTI/canary/API bypass)."""
    cfg = config or EngineConfig()
    engine = DetectionEngine()
    engine.register_detector(DirectoryEnumerationDetector())
    engine.register_detector(EndpointEnumerationDetector(cfg))
    engine.register_detector(SqlInjectionDetector())
    engine.register_detector(XSSDetector())
    engine.register_detector(PathTraversalDetector())
    engine.register_detector(CommandInjectionDetector())
    engine.register_detector(BruteForceDetector(cfg))
    engine.register_detector(SuspiciousRequestDetector(cfg))
    engine.register_detector(SsrfCloudMetadataDetector())
    engine.register_detector(TemplateSstiExploitDetector())
    engine.register_detector(ApiAbuseAuthBypassDetector())
    engine.register_detector(HoneytokenTrapDetector())
    return engine
