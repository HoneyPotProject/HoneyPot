"""Composition helpers for registering detectors and building the listener."""

from __future__ import annotations

from engine.analyzers.automation import AutomationAnalyzer
from engine.analyzers.behavior import BehaviorAnalyzer
from engine.analyzers.session_analyzer import SessionAnalyzer
from engine.collectors.request_collector import RequestCollector
from engine.core.config import EngineConfig
from engine.core.engine import DetectionEngine
from engine.detectors.brute_force import BruteForceDetector
from engine.detectors.command_injection import CommandInjectionDetector
from engine.detectors.directory_enum import DirectoryEnumerationDetector
from engine.detectors.endpoint_enum import EndpointEnumerationDetector
from engine.detectors.path_traversal import PathTraversalDetector
from engine.detectors.sql_injection import SQLInjectionDetector
from engine.detectors.suspicious_request import SuspiciousRequestDetector
from engine.detectors.xss import XSSDetector
from engine.events.event_processor import EventProcessor
from engine.events.storage_interface import EventSink
from engine.server.http_server import HoneypotHTTPServer
from engine.server.request_handler import RequestHandler
from engine.server.response_simulator import ResponseSimulator


def register_default_detectors(
    engine: DetectionEngine,
    config: EngineConfig | None = None,
) -> DetectionEngine:
    cfg = config or EngineConfig()
    for detector in (
        DirectoryEnumerationDetector(),
        SQLInjectionDetector(cfg),
        XSSDetector(cfg),
        PathTraversalDetector(cfg),
        CommandInjectionDetector(cfg),
        SuspiciousRequestDetector(cfg),
        BruteForceDetector(cfg),
        EndpointEnumerationDetector(cfg),
    ):
        engine.register_detector(detector)
    return engine


def build_honeypot_stack(
    sink: EventSink,
    host: str,
    port: int,
    config: EngineConfig | None = None,
) -> tuple[DetectionEngine, HoneypotHTTPServer, EventProcessor]:
    cfg = config or EngineConfig()
    engine = register_default_detectors(DetectionEngine(), cfg)
    behavior = BehaviorAnalyzer(cfg)
    automation = AutomationAnalyzer(cfg)
    sessions = SessionAnalyzer(cfg)
    processor = EventProcessor(sink, behavior, automation, sessions)
    handler = RequestHandler(
        RequestCollector(cfg),
        engine,
        processor,
        ResponseSimulator(),
        cfg,
    )
    server = HoneypotHTTPServer(host, port, handler, cfg)
    return engine, server, processor
