from datetime import UTC, datetime, timedelta

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.detectors.brute_force import BruteForceDetector
from engine.detectors.endpoint_enum import EndpointEnumerationDetector


def _ctx(path: str, method: str = "GET", ip: str = "10.0.0.9", ts: datetime | None = None) -> RequestContext:
    return RequestContext(
        source_ip=ip,
        method=method,
        path=path,
        query_params={},
        headers={"host": "localhost"},
        body="username=admin&password=test",
        timestamp=ts or datetime.now(UTC),
        request_id="req",
    )


def test_brute_force_threshold():
    detector = BruteForceDetector()
    now = datetime.now(UTC)
    results = []
    for index in range(5):
        results = detector.analyze(_ctx("/login", "POST", ts=now + timedelta(seconds=index)))
    assert results
    assert results[0].category == AttackCategory.BRUTE_FORCE


def test_endpoint_enum_threshold():
    detector = EndpointEnumerationDetector()
    now = datetime.now(UTC)
    last = []
    for index in range(15):
        last = detector.analyze(_ctx(f"/probe/{index}", ts=now + timedelta(milliseconds=index)))
    assert last
    assert last[0].category == AttackCategory.ENDPOINT_ENUMERATION


def test_dummy_result_shape():
    result = DetectionResult("x", AttackCategory.XSS, Severity.LOW, 0.4, "r", "e")
    assert result.detector_name == "x"
