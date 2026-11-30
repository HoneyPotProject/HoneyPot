import dataclasses

import pytest

from engine.collectors.request_collector import build_context
from engine.core.config import EngineConfig


def make(**overrides):
    args = {"source_ip": "127.0.0.1", "method": "get", "target": "/", "headers": {}, "body": b""}
    args.update(overrides)
    return build_context(**args)


def test_invalid_ip_rejected():
    for bad in ("999.1.1.1", "abc", ""):
        with pytest.raises(ValueError):
            make(source_ip=bad)


def test_ipv6_accepted():
    assert make(source_ip="::1").source_ip == "::1"


def test_sensitive_headers_redacted_and_names_lowercased():
    ctx = make(headers={"Authorization": "Bearer abc", "Cookie": "s=1", "Host": "x"})
    assert ctx.headers["authorization"] == "[REDACTED]"
    assert ctx.headers["cookie"] == "[REDACTED]"
    assert ctx.headers["host"] == "x"


def test_form_password_redacted_username_kept():
    ctx = make(method="POST", body=b"username=admin&password=hunter2")
    assert "username=admin" in ctx.body
    assert "hunter2" not in repr(ctx)


def test_json_password_redacted():
    ctx = make(method="POST", body=b'{"username": "admin", "password": "hunter2"}')
    assert "admin" in ctx.body
    assert "hunter2" not in repr(ctx)


def test_query_secret_redacted():
    ctx = make(target="/x?token=abc123&q=hello")
    assert ctx.query_params["token"] == "[REDACTED]"
    assert ctx.query_params["q"] == "hello"
    assert "abc123" not in repr(ctx)


def test_oversized_body_truncated():
    cfg = EngineConfig(max_body_bytes=10)
    assert len(make(body=b"a" * 1000, config=cfg).body) == 10


def test_invalid_utf8_does_not_crash():
    assert make(body=b"\xff\xfe\xfa").body != ""


def test_path_stays_raw_and_query_split():
    ctx = make(target="/%2e%2e/a?x=1#frag")
    assert ctx.path == "/%2e%2e/a"
    assert ctx.query_params == {"x": "1"}


def test_double_slash_target_keeps_path():
    assert make(target="//admin").path == "//admin"


def test_context_is_read_only():
    ctx = make()
    with pytest.raises(dataclasses.FrozenInstanceError):
        ctx.path = "/x"
    with pytest.raises(TypeError):
        ctx.headers["a"] = "b"
