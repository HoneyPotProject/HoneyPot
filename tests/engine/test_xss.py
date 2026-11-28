from datetime import UTC, datetime

import pytest

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory
from engine.detectors.xss import XSSDetector


def _ctx(*, path: str = "/", query: dict[str, str] | None = None, body: str = "") -> RequestContext:
    return RequestContext(
        source_ip="127.0.0.1",
        method="GET",
        path=path,
        query_params=query or {},
        headers={"host": "localhost"},
        body=body,
        timestamp=datetime.now(UTC),
        request_id="req-xss",
    )


@pytest.mark.parametrize(
    "payload",
    [
        "<script>alert(1)</script>",
        "<img src=x onerror=alert(1)>",
        "<svg onload=alert(1)>",
        "javascript:alert(1)",
        "%3Cscript%3Ealert(1)%3C/script%3E",
        "%253Cscript%253Ealert(1)%253C/script%253E",
        "&lt;script&gt;alert(1)&lt;/script&gt;",
    ],
)
def test_xss_payloads_detected(payload: str):
    detector = XSSDetector()
    results = detector.analyze(_ctx(query={"q": payload}))

    assert results
    assert all(r.category == AttackCategory.XSS for r in results)
    assert all(r.detector == "xss" for r in results)


@pytest.mark.parametrize(
    "query",
    [
        {"onboarding": "true"},
        {"q": "onboarding=true"},
        {"math": "2 < 3 and 5 > 4"},
        {"math_entities": "2 &lt; 3 and 5 &gt; 4"},
        {"text": "movie script"},
    ],
)
def test_benign_inputs_not_flagged(query: dict[str, str]):
    detector = XSSDetector()
    assert detector.analyze(_ctx(query=query)) == []