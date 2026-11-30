from datetime import UTC, datetime, timedelta

from engine.analyzers.automation import AutomationAnalyzer
from engine.analyzers.behavior import BehaviorAnalyzer
from engine.analyzers.session_analyzer import SessionAnalyzer
from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.windows import SlidingWindowStore
from engine.detectors.brute_force import BruteForceDetector
from engine.detectors.endpoint_enum import EndpointEnumerationDetector


def _ctx(path: str = "/", method: str = "GET", offset_seconds: float = 0.0) -> RequestContext:
    return RequestContext(
        source_ip="10.0.0.5",
        method=method,
        path=path,
        query_params={},
        headers={"host": "localhost"},
        body="",
        timestamp=datetime(2026, 1, 1, tzinfo=UTC) + timedelta(seconds=offset_seconds),
        request_id="req-b",
    )


def test_sliding_window_evicts_oldest_source():
    store = SlidingWindowStore(max_sources=2, max_entries_per_source=5)
    store.record("ip1", "a", now=10.0)
    store.record("ip2", "b", now=11.0)
    store.record("ip3", "c", now=12.0)

    assert store.source_count() == 2
    assert store.entries("ip1", 60, now=12.0) == []
    assert store.entries("ip3", 60, now=12.0) == ["c"]


def test_brute_force_detector_triggers_at_threshold():
    cfg = EngineConfig(brute_force_attempts=3, brute_force_window_seconds=60)
    detector = BruteForceDetector(config=cfg)

    assert detector.analyze(_ctx("/login", "POST", 1)) == []
    assert detector.analyze(_ctx("/login", "POST", 2)) == []
    results = detector.analyze(_ctx("/login", "POST", 3))

    assert len(results) == 1
    assert results[0].category == AttackCategory.BRUTE_FORCE
    assert results[0].severity == Severity.MEDIUM


def test_endpoint_enum_detector_triggers_on_distinct_paths():
    cfg = EngineConfig(endpoint_enum_distinct_paths=4, endpoint_enum_window_seconds=60)
    detector = EndpointEnumerationDetector(config=cfg)

    for i in range(3):
        assert detector.analyze(_ctx(f"/p{i}", "GET", i)) == []
    results = detector.analyze(_ctx("/p3", "GET", 4))

    assert len(results) == 1
    assert results[0].category == AttackCategory.ENDPOINT_ENUMERATION


def test_analyzers_produce_bounded_scores_and_sessions():
    beh = BehaviorAnalyzer(EngineConfig(endpoint_enum_distinct_paths=3))
    auto = AutomationAnalyzer()
    sess = SessionAnalyzer(EngineConfig(session_idle_gap_seconds=60))

    dets = [
        DetectionResult("d1", AttackCategory.XSS, Severity.HIGH, 0.8, "r1", "e1"),
        DetectionResult("d2", AttackCategory.SQL_INJECTION, Severity.HIGH, 0.9, "r2", "e2"),
    ]
    for i in range(10):
        c = _ctx(f"/x{i}", "GET", i * 1.0)
        score = beh.record(c, dets if i == 0 else [])
        auto_score = auto.score(c)
        s = sess.record(c.source_ip, c.timestamp.timestamp())

    assert 0 <= score <= 100
    assert score >= 35
    assert 0.0 <= auto_score <= 1.0
    assert s.request_count == 10
