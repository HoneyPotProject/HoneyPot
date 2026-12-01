import socket
from datetime import datetime, timedelta

import pytest
from starlette.testclient import TestClient


def _send_probe(port: int, payload: bytes) -> None:
    with socket.create_connection(("127.0.0.1", port), timeout=3) as sock:
        sock.sendall(payload)
        sock.settimeout(2)
        try:
            sock.recv(2048)
        except OSError:
            pass


def test_websocket_rejects_bad_key_and_accepts_api_key():
    from backend.main import app

    with TestClient(app) as client:
        with pytest.raises(Exception):
            with client.websocket_connect("/ws/events?api_key=wrong"):
                pass
        with client.websocket_connect("/ws/events?api_key=test-api-key") as ws:
            ws.send_text("ping")


def test_websocket_cookie_auth_receives_live_security_event():
    from backend.config import settings
    from backend.main import app

    with TestClient(app) as client:
        login_res = client.post(
            "/api/auth/login",
            json={"username": settings.ADMIN_USERNAME, "password": settings.ADMIN_PASSWORD},
        )
        assert login_res.status_code == 200

        with client.websocket_connect("/ws/events") as ws:
            _send_probe(
                settings.HONEYPOT_PORT,
                b"GET /search?q=1'+UNION+SELECT+password+FROM+users HTTP/1.1\r\nHost: localhost\r\n\r\n",
            )
            msg = ws.receive_json()
            assert msg["type"] == "security_event"
            data = msg["data"]
            assert data["event_id"]
            assert data["source_ip"]
            assert data["attack_category"]
            assert "evidence" in data
            assert "request_id" in data
            assert "metadata" in data
            ts = datetime.fromisoformat(data["timestamp"])
            assert ts.tzinfo is not None
            assert ts.utcoffset() == timedelta(0)
