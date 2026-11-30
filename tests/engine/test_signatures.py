import time

import pytest

from engine.rules.signatures import (
    COMMAND_INJECTION_RULES,
    PATH_TRAVERSAL_RULES,
    SQLI_RULES,
    XSS_RULES,
)


@pytest.mark.parametrize(
    "sample",
    [
        "union select 1,2",
        "or 1=1",
        "admin'--",
        "; drop table users",
        "sleep(5)",
        "load_file('/etc/passwd')",
    ],
)
def test_sqli_rules_must_match(sample: str):
    assert any(rule.pattern.search(sample) for rule in SQLI_RULES)


@pytest.mark.parametrize(
    "sample",
    [
        "select a laptop",
        "o'brien",
        "union of two sets",
        "intro-to-sql",
        "5 or 6 items",
    ],
)
def test_sqli_rules_must_not_match(sample: str):
    assert not any(rule.pattern.search(sample) for rule in SQLI_RULES)


@pytest.mark.parametrize(
    "sample",
    [
        "<script>alert(1)</script>",
        "<img src=x onerror=alert(1)>",
        "javascript:alert(1)",
        "vbscript:msgbox(1)",
        "<iframe src=x>",
    ],
)
def test_xss_rules_must_match(sample: str):
    assert any(rule.pattern.search(sample) for rule in XSS_RULES)


@pytest.mark.parametrize(
    "sample",
    [
        "onboarding=true",
        "2 < 3 and 5 > 4",
        "movie script",
    ],
)
def test_xss_rules_must_not_match(sample: str):
    assert not any(rule.pattern.search(sample) for rule in XSS_RULES)


def test_all_rules_finish_quickly_on_8192_chars():
    hostile_inputs = ["'" * 8_192, "<" * 8_192, "a" * 8_191 + "'", "../" * 2_730]
    all_rules = SQLI_RULES + XSS_RULES + PATH_TRAVERSAL_RULES + COMMAND_INJECTION_RULES

    for rule in all_rules:
        for text in hostile_inputs:
            start = time.perf_counter()
            rule.pattern.search(text)
            assert time.perf_counter() - start < 0.2, f"Slow rule: {rule.name}"
