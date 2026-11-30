# Management API Documentation

All endpoints except `/api/health` and `/api/auth/login` require either a valid `X-API-Key` header or an authenticated session cookie.

## REST Endpoints
- `GET /api/health` — Liveness check (unauthenticated).
- `POST /api/auth/login` — Authenticate with `username` / `password` and receive a session cookie.
- `GET /api/events` — Paginated event list with `severity`, `category`, `source_ip`, date-range, and search filters.
- `GET /api/events/{event_id}` — Single event detail with `detection_results` and redacted evidence.
- `GET /api/statistics` — Totals, category/severity breakdowns, timeline, and top targeted paths.
- `GET /api/attackers` — Paginated observed source IPs (`source_observations`).
- `GET /api/attackers/{source_ip}` — Per-source summary and recent events.
- `GET /api/detectors` — Registered detectors and status.
- `GET /api/system/status` — Database health, queue depth, and processed event counters.

## WebSocket
- `WS /ws/events?api_key=<key>` — Streams new `SecurityEvent` payloads and periodic `{"type": "ping"}` heartbeats.
