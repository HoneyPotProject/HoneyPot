import asyncio
import socket
from datetime import datetime, timedelta

import pytest


def _send(port: int, payload: bytes) -> None:
    with socket.create_connection(("127.0.0.1", port), timeout=3) as sock:
        sock.sendall(payload)
        sock.settimeout(2)
        try:
            sock.recv(2048)
        except OSError:
            pass


@pytest.mark.asyncio
async def test_http_probe_persists_and_is_queryable(client, api_headers):
    from backend.config import settings

    _send(
        settings.HONEYPOT_PORT,
        b"GET /search?q=1'+UNION+SELECT+password+FROM+users HTTP/1.1\r\nHost: localhost\r\n\r\n",
    )
    found = None
    for _ in range(20):
        await asyncio.sleep(0.15)
        response = await client.get("/api/events", headers=api_headers)
        assert response.status_code == 200
        payload = response.json()
        if payload["total"] > 0:
            found = payload["events"][0]
            break
    assert found is not None, "engine event was not persisted"
    assert found["source_ip"]
    assert found["attack_category"]
    parsed_ts = datetime.fromisoformat(found["timestamp"])
    assert parsed_ts.tzinfo is not None
    assert parsed_ts.utcoffset() == timedelta(0)

    detail = await client.get(f"/api/events/{found['event_id']}", headers=api_headers)
    assert detail.status_code == 200
    detail_ts = datetime.fromisoformat(detail.json()["timestamp"])
    assert detail_ts.tzinfo is not None
    assert detail_ts.utcoffset() == timedelta(0)

    attackers = await client.get("/api/attackers", headers=api_headers)
    assert attackers.status_code == 200
    first_src = attackers.json()["sources"][0]
    assert datetime.fromisoformat(first_src["first_seen"]).utcoffset() == timedelta(0)
    assert datetime.fromisoformat(first_src["last_seen"]).utcoffset() == timedelta(0)

    timeline = await client.get("/api/statistics/timeline", headers=api_headers)
    assert timeline.status_code == 200
    assert timeline.json()["timeline"]
    assert datetime.fromisoformat(timeline.json()["timeline"][0]["time"]).utcoffset() == timedelta(0)

    stats = await client.get("/api/statistics", headers=api_headers)
    assert stats.json()["total_events"] >= 1
