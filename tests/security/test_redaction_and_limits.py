from engine.collectors.request_collector import RequestCollector
from engine.core.config import EngineConfig
from engine.core.normalizer import MAX_INPUT_LENGTH, normalize
from engine.server.response_simulator import ResponseSimulator


def test_authorization_and_password_redacted():
    ctx = RequestCollector(EngineConfig()).collect(
        b"GET / HTTP/1.1\r\nHost: h\r\nAuthorization: Bearer secret-token\r\n\r\npassword=secret123",
        "127.0.0.1",
    )
    assert ctx.headers["authorization"] == "[REDACTED]"
    assert "[REDACTED]" in ctx.body
    assert "secret123" not in ctx.body


def test_invalid_ip_rejected():
    try:
        RequestCollector().collect(b"GET / HTTP/1.1\r\nHost: h\r\n\r\n", "not-an-ip")
        raise AssertionError("expected ValueError")
    except ValueError:
        pass


def test_normalizer_bounds_huge_input():
    result = normalize("A" * 1_000_000)
    assert len(result) == MAX_INPUT_LENGTH


def test_response_simulator_does_not_echo_payload():
    from datetime import UTC, datetime

    from engine.core.context import RequestContext

    ctx = RequestContext(
        source_ip="127.0.0.1",
        method="GET",
        path="/login",
        query_params={"q": "<script>alert(1)</script>"},
        headers={"host": "localhost"},
        body="<script>alert(1)</script>",
        timestamp=datetime.now(UTC),
        request_id="r",
    )
    response = ResponseSimulator().respond(ctx)
    assert b"<script>alert(1)</script>" not in response
