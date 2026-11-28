# Phase 4 — Person 2: Inspection Helper & XSS Detector

This document contains the complete implementation for **Person 2 (Phase 4)** across both branches:
1. `feature/phase4-inspection`: `engine/core/inspection.py` + `tests/engine/test_inspection.py`
2. `feature/phase4-xss`: `engine/detectors/xss.py` + `tests/engine/test_xss.py`

---

## Contract Notes (Dependencies from Person 3)

- **`EngineConfig` (`engine/core/config.py`)**: Person 3 should add `max_query_params: int = 50`. The helper reads `getattr(config, "max_query_params", 50)` so it works cleanly with or without that field.
- **`XSS_RULES` (`engine/rules/signatures.py`)**: Person 3 defines `RegexRule` and `XSS_RULES: tuple[RegexRule, ...]` where each rule has:
  - `pattern: re.Pattern[str]`
  - `severity: Severity`
  - `confidence: float`
  - `description: str`

---

## Branch 1: `feature/phase4-inspection`

### 1. `engine/core/inspection.py`

**Actual file location:** `C:\honeypot\HoneyPot\engine\core\inspection.py` (relative path: `engine/core/inspection.py`)

```python
"""Extracts and normalizes inspectable text fields from a RequestContext."""

from dataclasses import dataclass

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.normalizer import normalize

_DEFAULT_CONFIG = EngineConfig()


@dataclass(frozen=True)
class InspectedText:
    """A single normalized text value paired with where it came from."""

    location: str
    text: str


def extract_inspectable_texts(
    context: RequestContext,
    *,
    config: EngineConfig | None = None,
) -> list[InspectedText]:
    """Return normalized non-empty texts from path, query, headers, and body.

    - ``path`` uses ``plus_as_space=False``
    - ``query:<key>`` values are capped at ``max_query_params`` (default 50)
    - ``header:<key>`` values use default normalization
    - ``body`` uses ``plus_as_space=True``
    """
    cfg = config or _DEFAULT_CONFIG
    max_params = getattr(cfg, "max_query_params", 50)
    items: list[InspectedText] = []

    if context.path:
        norm_path = normalize(context.path, plus_as_space=False)
        if norm_path:
            items.append(InspectedText(location="path", text=norm_path))

    for key, value in list(context.query_params.items())[:max_params]:
        if not value:
            continue
        norm_val = normalize(value)
        if norm_val:
            items.append(InspectedText(location=f"query:{key}", text=norm_val))

    for key, value in context.headers.items():
        if not value:
            continue
        norm_val = normalize(value)
        if norm_val:
            items.append(InspectedText(location=f"header:{key}", text=norm_val))

    if context.body:
        norm_body = normalize(context.body, plus_as_space=True)
        if norm_body:
            items.append(InspectedText(location="body", text=norm_body))

    return items
```

---

### 2. `tests/engine/test_inspection.py`

**Actual file location:** `C:\honeypot\HoneyPot\tests\engine\test_inspection.py` (relative path: `tests/engine/test_inspection.py`)

```python
from datetime import UTC, datetime

from engine.core.context import RequestContext
from engine.core.inspection import extract_inspectable_texts


def _ctx(**overrides) -> RequestContext:
    data = {
        "source_ip": "127.0.0.1",
        "method": "POST",
        "path": "/search",
        "query_params": {"q": "hello"},
        "headers": {"user-agent": "Mozilla/5.0"},
        "body": "name=alice",
        "timestamp": datetime.now(UTC),
        "request_id": "req-1",
    }
    data.update(overrides)
    return RequestContext(**data)


def test_all_locations_extracted_with_correct_labels():
    items = extract_inspectable_texts(_ctx())
    locations = {item.location: item.text for item in items}

    assert locations["path"] == "/search"
    assert locations["query:q"] == "hello"
    assert locations["header:user-agent"] == "mozilla/5.0"
    assert locations["body"] == "name=alice"


def test_empty_values_are_skipped():
    ctx = _ctx(
        path="",
        query_params={"empty": "", "ok": "val"},
        headers={"x-empty": "", "host": "localhost"},
        body="",
    )
    items = extract_inspectable_texts(ctx)
    locations = [item.location for item in items]

    assert "path" not in locations
    assert "query:empty" not in locations
    assert "header:x-empty" not in locations
    assert "body" not in locations
    assert "query:ok" in locations
    assert "header:host" in locations


def test_double_encoded_query_value_is_decoded():
    ctx = _ctx(query_params={"q": "%253Cscript%253E"})
    items = extract_inspectable_texts(ctx)
    by_loc = {item.location: item.text for item in items}

    assert by_loc["query:q"] == "<script>"


def test_body_decodes_plus_as_space_but_path_does_not():
    ctx = _ctx(path="/a+b", body="hello+world")
    items = extract_inspectable_texts(ctx)
    by_loc = {item.location: item.text for item in items}

    assert by_loc["path"] == "/a+b"
    assert by_loc["body"] == "hello world"


def test_query_params_capped_at_50():
    many_params = {f"k{i}": f"v{i}" for i in range(80)}
    ctx = _ctx(query_params=many_params)
    items = extract_inspectable_texts(ctx)
    query_items = [item for item in items if item.location.startswith("query:")]

    assert len(query_items) == 50


def test_redacted_secrets_never_appear_in_clear():
    ctx = _ctx(
        headers={"authorization": "[REDACTED]", "cookie": "[REDACTED]"},
        body="password=[REDACTED]",
    )
    items = extract_inspectable_texts(ctx)
    joined = " ".join(item.text for item in items)

    assert "[redacted]" in joined
    assert "secret-token" not in joined
```

---

## Branch 2: `feature/phase4-xss`

### 3. `engine/detectors/xss.py`

**Actual file location:** `C:\honeypot\HoneyPot\engine\detectors\xss.py` (relative path: `engine/detectors/xss.py`)

```python
"""Detects Cross-Site Scripting (XSS) patterns in normalized request inputs."""

import html
import re

from engine.core.context import RequestContext
from engine.core.detection import AttackCategory, DetectionResult
from engine.core.inspection import extract_inspectable_texts
from engine.detectors.base import BaseDetector
from engine.rules.signatures import XSS_RULES

_EVIDENCE_CONTEXT = 20
_MAX_EVIDENCE_LEN = 200


def _snippet(text: str, match: re.Match[str], location: str) -> str:
    start = max(0, match.start() - _EVIDENCE_CONTEXT)
    end = min(len(text), match.end() + _EVIDENCE_CONTEXT)
    fragment = text[start:end]
    return f"{location}: {fragment}"[:_MAX_EVIDENCE_LEN]


class XSSDetector(BaseDetector):
    """Flags HTML/JavaScript XSS patterns without executing input."""

    name = "xss"
    category = AttackCategory.XSS
    description = "Flags cross-site scripting (XSS) patterns in request inputs"

    def analyze(self, context: RequestContext) -> list[DetectionResult]:
        results: list[DetectionResult] = []
        seen: set[tuple[str, str]] = set()

        for item in extract_inspectable_texts(context):
            candidates = [item.text]
            unescaped = html.unescape(item.text)
            if unescaped != item.text:
                candidates.append(unescaped)

            for rule in XSS_RULES:
                rule_key = (item.location, rule.description)
                if rule_key in seen:
                    continue

                for candidate in candidates:
                    match = rule.pattern.search(candidate)
                    if match is not None:
                        seen.add(rule_key)
                        results.append(
                            DetectionResult(
                                detector=self.name,
                                category=self.category,
                                severity=rule.severity,
                                confidence=rule.confidence,
                                reason=f"Request matched an XSS pattern ({rule.description})",
                                evidence=_snippet(candidate, match, item.location),
                            )
                        )
                        break

        return results
```

---

### 4. `tests/engine/test_xss.py`

**Actual file location:** `C:\honeypot\HoneyPot\tests\engine\test_xss.py` (relative path: `tests/engine/test_xss.py`)

```python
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
```
