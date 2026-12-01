import pytest


@pytest.mark.asyncio
async def test_health_unauthenticated(client):
    response = await client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


@pytest.mark.asyncio
async def test_events_require_auth(client):
    response = await client.get("/api/events")
    assert response.status_code == 401


@pytest.mark.asyncio
async def test_login_and_list_events(client):
    bad = await client.post("/api/auth/login", json={"username": "admin", "password": "nope"})
    assert bad.status_code == 401
    ok = await client.post("/api/auth/login", json={"username": "admin", "password": "admin"})
    assert ok.status_code == 200
    events = await client.get("/api/events")
    assert events.status_code == 200
    body = events.json()
    assert "events" in body
    assert "total" in body


@pytest.mark.asyncio
async def test_statistics_and_detectors(client, api_headers):
    stats = await client.get("/api/statistics", headers=api_headers)
    assert stats.status_code == 200
    data = stats.json()
    assert "total_events" in data
    assert "critical_events" in data
    dets = await client.get("/api/detectors", headers=api_headers)
    assert dets.status_code == 200
    assert dets.json()["total"] >= 8


@pytest.mark.asyncio
async def test_system_status_checks_db(client, api_headers):
    status = await client.get("/api/system/status", headers=api_headers)
    assert status.status_code == 200
    body = status.json()
    assert body["database_status"] == "ok"
    assert "queue_depth" in body
    assert "processed_events" in body


@pytest.mark.asyncio
async def test_events_search_filter(client, api_headers):
    from backend.database.connection import AsyncSessionLocal
    from backend.database.repository import EventRepository
    from datetime import datetime, timezone
    import uuid

    evt_id = str(uuid.uuid4())
    async with AsyncSessionLocal() as db:
        await EventRepository.create(
            db,
            {
                "event_id": evt_id,
                "source_ip": "198.51.100.42",
                "timestamp": datetime.now(timezone.utc),
                "attack_category": "sql_injection",
                "severity": "critical",
                "confidence": 0.95,
                "detector_names": ["sqli_detector"],
                "detection_reasons": ["Detected UNION SELECT payload"],
                "evidence": {"query": "id=1 UNION SELECT"},
                "target": "/api/login",
                "method": "POST",
                "path": "/api/login?user=admin",
                "request_id": "req-search-1",
                "metadata": {},
            },
        )
        await db.commit()

    for query in ["198.51.100.42", "SQL injection", "UNION SELECT", "POST", "/api/login", evt_id]:
        resp = await client.get(f"/api/events?search={query}", headers=api_headers)
        assert resp.status_code == 200
        ids = [e["event_id"] for e in resp.json()["events"]]
        assert evt_id in ids, f"Expected {evt_id} for search={query!r}"

    miss = await client.get("/api/events?search=nonexistent-needle-xyz", headers=api_headers)
    assert miss.status_code == 200
    assert evt_id not in [e["event_id"] for e in miss.json()["events"]]
