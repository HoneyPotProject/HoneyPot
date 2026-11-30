import os
import subprocess

import pytest

from engine.collectors.request_collector import build_context
from engine.core.config import EngineConfig
from engine.core.engine import DetectionEngine
from engine.detectors.command_injection import CommandInjectionDetector
from engine.detectors.path_traversal import PathTraversalDetector
from engine.detectors.sql_injection import SqlInjectionDetector
from engine.detectors.suspicious_request import SuspiciousRequestDetector
from engine.detectors.xss import XSSDetector


def test_engine_never_executes_commands_or_opens_files(monkeypatch: pytest.MonkeyPatch):
    def _forbid(*args, **kwargs):
        raise AssertionError("Execution is forbidden")

    monkeypatch.setattr(os, "system", _forbid)
    monkeypatch.setattr(subprocess, "run", _forbid)
    monkeypatch.setattr(subprocess, "Popen", _forbid)

    engine = DetectionEngine()
    engine.register_detector(CommandInjectionDetector())
    engine.register_detector(PathTraversalDetector())
    engine.register_detector(SqlInjectionDetector())
    engine.register_detector(XSSDetector())

    ctx = build_context(
        source_ip="127.0.0.1",
        method="POST",
        target="/run?cmd=%3Bid%3Bcat+/etc/passwd",
        headers={"host": "localhost"},
        body=b"q=1'+OR+1=1--&x=<script>alert(1)</script>",
    )
    results = engine.analyze(ctx)
    assert len(results) >= 3


def test_collector_enforces_body_limit_and_redacts_secrets():
    cfg = EngineConfig(max_body_bytes=64)
    big_body = b"username=alice&password=supersecret&pad=" + b"A" * 500
    ctx = build_context(
        source_ip="127.0.0.1",
        method="POST",
        target="/login?token=secret123",
        headers={
            "host": "localhost",
            "authorization": "Bearer topsecret",
            "cookie": "session=abc",
        },
        body=big_body,
        config=cfg,
    )

    assert len(ctx.body.encode("utf-8")) <= 256
    assert ctx.headers["authorization"] == "[REDACTED]"
    assert ctx.headers["cookie"] == "[REDACTED]"
    assert ctx.query_params["token"] == "[REDACTED]"
    assert "supersecret" not in ctx.body


def test_suspicious_request_flags_oversized_url_and_headers():
    cfg = EngineConfig(max_url_length=32, max_header_count=2, max_header_bytes=64)
    detector = SuspiciousRequestDetector(cfg)
    ctx = build_context(
        source_ip="127.0.0.1",
        method="GET",
        target="/" + "x" * 100,
        headers={"host": "localhost", "a": "1", "b": "2"},
        body=b"",
        config=cfg,
    )
    assert detector.analyze(ctx)
