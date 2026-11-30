from dataclasses import dataclass
from datetime import UTC, datetime

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, Severity
from engine.detectors.suspicious_request import SuspiciousRequestDetector


def _ctx(
    *,
    method: str = "GET",
    path: str = "/",
    headers: dict[str, str] | None = None,
) -> RequestContext:
    return RequestContext(
        source_ip="127.0.0.1",
        method=method,
        path=path,
        query_params={},
        headers={"host": "localhost"} if headers is None else headers,
        body="",
        timestamp=datetime.now(UTC),
        request_id="req-susp",
    )


def test_normal_request_not_flagged():
    detector = SuspiciousRequestDetector()
    assert detector.analyze(_ctx()) == []


def test_single_weak_signal_is_silent():
    detector = SuspiciousRequestDetector()
    assert detector.analyze(_ctx(headers={"host": "localhost", "user-agent": "sqlmap/1.7"})) == []
    assert detector.analyze(_ctx(headers={})) == []


def test_multiple_weak_signals_trigger_low_severity():
    detector = SuspiciousRequestDetector()
    results = detector.analyze(_ctx(headers={"user-agent": "nikto/2.1"}))

    assert len(results) == 1
    assert results[0].category == AttackCategory.SUSPICIOUS_REQUEST
    assert results[0].severity == Severity.LOW
    assert results[0].confidence <= 0.6


def test_unusual_method_detected():
    detector = SuspiciousRequestDetector()
    results = detector.analyze(_ctx(method="TRACE"))

    assert len(results) == 1
    assert results[0].severity == Severity.LOW
    assert results[0].confidence <= 0.6


def test_oversized_url_and_headers_detected():
    cfg = EngineConfig(max_url_length=32, max_header_count=2, max_header_bytes=64)
    detector = SuspiciousRequestDetector(config=cfg)

    assert detector.analyze(_ctx(path="/" + "a" * 50))
    assert detector.analyze(_ctx(headers={"host": "localhost", "a": "1", "b": "2"}))
    assert detector.analyze(_ctx(headers={"host": "localhost", "x-big": "z" * 100}))


def test_control_characters_detected():
    detector = SuspiciousRequestDetector()
    assert detector.analyze(_ctx(path="/bad\x07path"))
    assert detector.analyze(_ctx(headers={"host": "localhost", "x-test": "a\x01b"}))


def test_conflicting_content_length_and_transfer_encoding_detected():
    detector = SuspiciousRequestDetector()
    results = detector.analyze(
        _ctx(
            headers={
                "host": "localhost",
                "content-length": "10",
                "transfer-encoding": "chunked",
            }
        )
    )
    assert len(results) == 1
    assert results[0].severity == Severity.LOW


def test_optional_parse_errors_hook_supported():
    @dataclass(frozen=True)
    class ContextWithParseErrors:
        source_ip: str = "127.0.0.1"
        method: str = "GET"
        path: str = "/"
        query_params: dict[str, str] = None  # type: ignore[assignment]
        headers: dict[str, str] = None  # type: ignore[assignment]
        body: str = ""
        parse_errors: tuple[str, ...] = ("malformed header line",)

        def __post_init__(self):
            object.__setattr__(self, "query_params", {})
            object.__setattr__(self, "headers", {"host": "localhost"})

    detector = SuspiciousRequestDetector()
    results = detector.analyze(ContextWithParseErrors())  # type: ignore[arg-type]
    assert len(results) == 1
    assert "parse_errors" in results[0].reason
