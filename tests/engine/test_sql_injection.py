from datetime import UTC, datetime
import time

import pytest

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, Severity
from engine.detectors.sql_injection import SqlInjectionDetector


def _ctx(
    *,
    path: str = "/",
    query: dict[str, str] | None = None,
    headers: dict[str, str] | None = None,
    body: str = "",
) -> RequestContext:
    return RequestContext(
        source_ip="127.0.0.1",
        method="GET",
        path=path,
        query_params=query or {},
        headers=headers or {"host": "localhost"},
        body=body,
        timestamp=datetime.now(UTC),
        request_id="req-sqli",
    )


@pytest.mark.parametrize(
    "payload",
    [
        "1' OR 1=1--",
        "' UNION SELECT username,password FROM users--",
        "admin'--",
        "1; DROP TABLE users",
        "1 AND SLEEP(5)",
        "1%27%20OR%201%3D1--",
        "1%2527%2520OR%25201%253D1--",
        "UnIoN SeLeCt 1,2,3",
    ],
)
def test_sqli_payloads_detected(payload: str):
    detector = SqlInjectionDetector()
    results = detector.analyze(_ctx(query={"q": payload}))

    assert results
    assert all(r.category == AttackCategory.SQL_INJECTION for r in results)
    assert all(r.severity == Severity.HIGH for r in results)
    assert all(0.0 < r.confidence < 1.0 for r in results)
    assert all("matched a SQL injection pattern" in r.reason for r in results)
    assert all("succeeded" not in r.reason.lower() for r in results)
    assert all(len(r.evidence) <= 200 for r in results)


def test_sqli_detected_from_all_locations():
    detector = SqlInjectionDetector()

    assert detector.analyze(_ctx(path="/users/1'%20OR%201=1--"))
    assert detector.analyze(_ctx(query={"q": "1' OR 1=1--"}))
    assert detector.analyze(_ctx(body="q=1'+or+1=1"))
    assert detector.analyze(_ctx(headers={"host": "localhost", "user-agent": "' UNION SELECT 1--"}))


@pytest.mark.parametrize(
    "query",
    [
        {"q": "select a laptop"},
        {"name": "O'Brien"},
        {"q": "union of two sets"},
        {"title": "intro-to-sql"},
        {"q": "5 or 6 items"},
    ],
)
def test_benign_inputs_not_flagged(query: dict[str, str]):
    detector = SqlInjectionDetector()
    assert detector.analyze(_ctx(query=query)) == []


@pytest.mark.parametrize(
    "nasty",
    [
        "'" * 8_192,
        "a" * 8_191 + "'",
        ("union " * 1_300)[:8_192],
    ],
)
def test_sqli_redos_timing(nasty: str):
    detector = SqlInjectionDetector()
    start = time.perf_counter()
    detector.analyze(_ctx(query={"q": nasty}))
    elapsed = time.perf_counter() - start
    assert elapsed < 0.5
