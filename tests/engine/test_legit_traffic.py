import dataclasses

import pytest

from engine.core.engine import DetectionEngine
from engine.detectors.command_injection import CommandInjectionDetector
from engine.detectors.directory_enum import DirectoryEnumerationDetector
from engine.detectors.path_traversal import PathTraversalDetector
from engine.detectors.sql_injection import SqlInjectionDetector
from engine.detectors.suspicious_request import SuspiciousRequestDetector
from engine.detectors.xss import XSSDetector

LEGIT_PATHS = [
    "/",
    "/index.html",
    "/search",
    "/blog/intro-to-sql",
    "/static/app.js",
    "/login",
    "/about",
    "/files/report..v2.pdf",
    "/files/report..final.pdf",
    "/items/1..10",
    "/releases/v1..2",
]


def _full_engine() -> DetectionEngine:
    engine = DetectionEngine()
    engine.register_detector(DirectoryEnumerationDetector())
    engine.register_detector(SqlInjectionDetector())
    engine.register_detector(XSSDetector())
    engine.register_detector(PathTraversalDetector())
    engine.register_detector(CommandInjectionDetector())
    engine.register_detector(SuspiciousRequestDetector())
    return engine


@pytest.mark.parametrize("path", LEGIT_PATHS)
def test_legit_paths_produce_no_detections(context, path):
    engine = _full_engine()
    assert engine.analyze(dataclasses.replace(context, path=path)) == []


def test_legit_login_and_search_and_headers_produce_no_detections(context):
    engine = _full_engine()

    login_ctx = dataclasses.replace(
        context,
        method="POST",
        path="/login",
        headers={
            "host": "localhost",
            "user-agent": "Mozilla/5.0",
            "content-type": "application/x-www-form-urlencoded",
        },
        body="username=alice&password=[REDACTED]",
    )
    search_ctx = dataclasses.replace(
        context,
        method="GET",
        path="/search",
        query_params={
            "q": "select a laptop",
            "name": "O'Brien",
            "onboarding": "true",
            "math": "2 < 3 and 5 > 4",
            "page": "catalog",
            "id": "3",
        },
        headers={"host": "localhost", "user-agent": "Mozilla/5.0"},
        body="comment=I love SQL and union rules",
    )

    assert engine.analyze(login_ctx) == []
    assert engine.analyze(search_ctx) == []
