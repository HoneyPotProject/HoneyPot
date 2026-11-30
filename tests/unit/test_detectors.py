from engine.collectors.request_collector import build_context
from engine.core.config import EngineConfig
from engine.core.detection import AttackCategory
from engine.core.engine import DetectionEngine
from engine.detectors.base import BaseDetector
from engine.detectors.command_injection import CommandInjectionDetector
from engine.detectors.directory_enum import DirectoryEnumerationDetector
from engine.detectors.path_traversal import PathTraversalDetector
from engine.detectors.sql_injection import SqlInjectionDetector
from engine.detectors.xss import XSSDetector


def _ctx(target: str, headers: dict[str, str] | None = None):
    return build_context(
        source_ip="127.0.0.1",
        method="GET",
        target=target,
        headers=headers or {"host": "localhost"},
        body=b"",
    )


def test_sql_injection_detects_union_select():
    ctx = _ctx("/x?q=1'+UNION+SELECT+1")
    results = SqlInjectionDetector().analyze(ctx)
    assert results
    assert results[0].category == AttackCategory.SQL_INJECTION


def test_xss_detects_script_tag():
    ctx = _ctx("/x?q=%3Cscript%3Ealert(1)%3C/script%3E")
    assert XSSDetector().analyze(ctx)


def test_path_traversal():
    ctx = _ctx("/static/../../../etc/passwd")
    assert PathTraversalDetector().analyze(ctx)


def test_command_injection():
    ctx = _ctx("/run?cmd=%3Bid")
    assert CommandInjectionDetector().analyze(ctx)


def test_directory_enum_env():
    ctx = _ctx("/.env")
    assert DirectoryEnumerationDetector().analyze(ctx)


def test_engine_isolates_detector_crash():
    class Boom(BaseDetector):
        name = "boom"
        category = AttackCategory.SUSPICIOUS_REQUEST

        def analyze(self, ctx):
            raise RuntimeError("boom")

    engine = DetectionEngine()
    engine.register_detector(Boom())
    engine.register_detector(DirectoryEnumerationDetector())
    results = engine.analyze(_ctx("/.env"))
    assert any(r.detector == "directory_enumeration" for r in results)


def test_collector_redacts_authorization():
    ctx = build_context(
        source_ip="127.0.0.1",
        method="GET",
        target="/",
        headers={"host": "localhost", "Authorization": "Bearer secret-token"},
        body=b"",
        config=EngineConfig(),
    )
    assert ctx.headers["authorization"] == "[REDACTED]"
