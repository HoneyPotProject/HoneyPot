from engine.collectors.request_collector import build_context
from engine.core.detection import AttackCategory
from engine.core.engine import DetectionEngine
from engine.detectors.command_injection import CommandInjectionDetector
from engine.detectors.directory_enum import DirectoryEnumerationDetector
from engine.detectors.path_traversal import PathTraversalDetector
from engine.detectors.sql_injection import SqlInjectionDetector
from engine.detectors.suspicious_request import SuspiciousRequestDetector
from engine.detectors.xss import XSSDetector


def _engine() -> DetectionEngine:
    engine = DetectionEngine()
    engine.register_detector(DirectoryEnumerationDetector())
    engine.register_detector(SqlInjectionDetector())
    engine.register_detector(XSSDetector())
    engine.register_detector(PathTraversalDetector())
    engine.register_detector(CommandInjectionDetector())
    engine.register_detector(SuspiciousRequestDetector())
    return engine


def test_phase3_e2e_directory_enum_encoded_env():
    ctx = build_context(
        source_ip="127.0.0.1",
        method="GET",
        target="/%2eenv",
        headers={"host": "localhost"},
        body=b"",
    )
    results = _engine().analyze(ctx)
    assert len(results) == 1
    assert results[0].category == AttackCategory.DIRECTORY_ENUMERATION


def test_phase4_e2e_sqli_probe():
    ctx = build_context(
        source_ip="127.0.0.1",
        method="GET",
        target="/search?q=1'+OR+1%3D1",
        headers={"host": "localhost"},
        body=b"",
    )
    results = _engine().analyze(ctx)
    assert any(r.category == AttackCategory.SQL_INJECTION for r in results)


def test_phase4_e2e_xss_probe():
    ctx = build_context(
        source_ip="127.0.0.1",
        method="GET",
        target="/q?x=%3Cscript%3Ealert(1)%3C/script%3E",
        headers={"host": "localhost"},
        body=b"",
    )
    results = _engine().analyze(ctx)
    assert any(r.category == AttackCategory.XSS for r in results)


def test_phase4_e2e_normal_request_clean():
    ctx = build_context(
        source_ip="127.0.0.1",
        method="GET",
        target="/search?q=select+a+laptop",
        headers={"host": "localhost", "user-agent": "Mozilla/5.0"},
        body=b"",
    )
    assert _engine().analyze(ctx) == []
