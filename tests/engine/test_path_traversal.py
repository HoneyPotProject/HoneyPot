from datetime import UTC, datetime

import pytest

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, Severity
from engine.detectors.path_traversal import PathTraversalDetector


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
        request_id="req-pt",
    )


@pytest.mark.parametrize(
    "payload",
    [
        "../etc/passwd",
        "..\\windows\\win.ini",
        "/static/../../../etc/passwd",
        "/static/%2e%2e%2fetc%2fpasswd",
        "/static/%252e%252e%252fetc%252fpasswd",
        "/static/....//etc/passwd",
        "/etc/passwd",
    ],
)
def test_path_traversal_detected_in_path(payload: str):
    detector = PathTraversalDetector()
    results = detector.analyze(_ctx(path=payload))

    assert results
    assert all(r.category == AttackCategory.PATH_TRAVERSAL for r in results)
    assert all(r.severity == Severity.HIGH for r in results)
    assert all(0.0 < r.confidence < 1.0 for r in results)


def test_path_traversal_detected_in_query_name_value_header_and_body():
    detector = PathTraversalDetector()

    assert detector.analyze(_ctx(query={"file": "../../etc/passwd"}))
    assert detector.analyze(_ctx(query={"../secret": "1"}))
    assert detector.analyze(_ctx(headers={"host": "localhost", "x-path": "../etc/shadow"}))
    assert detector.analyze(_ctx(body="path=..%2f..%2fetc%2fpasswd"))


@pytest.mark.parametrize(
    "path",
    [
        "/",
        "/files/report..final.pdf",
        "/items/1..10",
        "/releases/v1..2",
        "/static/app.js",
        "",
    ],
)
def test_benign_paths_not_flagged(path: str):
    detector = PathTraversalDetector()
    assert detector.analyze(_ctx(path=path)) == []


def test_huge_input_handled_safely():
    detector = PathTraversalDetector()
    assert detector.analyze(_ctx(path="/" + "a" * 50_000)) == []
