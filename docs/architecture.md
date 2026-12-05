# HoneyPot Architecture

## Two-Process Design
1. **Honeypot Process (`scripts/run_honeypot.py`)**: Runs `HoneypotHTTPServer` (decoy HTTP listener) and `ConnectionMonitor` (decoy TCP ports with `PortScanDetector`). Parses raw requests strictly, builds immutable `RequestContext` (redacting secrets), runs `DetectionEngine` + `BehaviorAnalyzer` / `AutomationAnalyzer` / `SessionAnalyzer`, merges findings in `EventProcessor`, and persists via `EventSink` into SQLite (WAL mode).
2. **Management API Process (`backend/main.py`)**: FastAPI service bound to `127.0.0.1:8000` serving REST endpoints and `/ws/events` WebSocket updates to the React dashboard (`frontend/`).
   - When `HONEYPOT_DISABLE_EMBEDDED=true` (used by `scripts/run_all.py` and `deploy/honeypot-api.service`), `LiveFeedPoller` polls SQLite every second for new rows written by Process 1 and pushes them to connected WebSocket clients.
   - In single-process dev mode (`uvicorn backend.main:app`), the embedded `HoneypotHTTPServer` and `EngineAdapter` start inside the API lifespan automatically.

## Engine Independence
`engine/` never imports `backend/`. It communicates with storage strictly through the abstract `EventSink` interface (`engine/events/storage_interface.py`).
