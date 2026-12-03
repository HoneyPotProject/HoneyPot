# HoneyPot Architecture

## Two-Process Design
1. **Honeypot Process (`scripts/run_honeypot.py`)**: Runs `HoneypotHTTPServer` (decoy HTTP listener) and `ConnectionMonitor` (decoy TCP ports). Parses raw requests strictly, builds immutable `RequestContext`, runs `DetectionEngine`, merges findings and analyzer scores in `EventProcessor`, and persists via `EventSink` into SQLite (WAL mode).
2. **Management API Process (`backend/main.py`)**: FastAPI service bound to `127.0.0.1:8000` serving REST endpoints and `/ws/events` WebSocket updates to the React dashboard (`frontend/`). In two-process mode (`EMBEDDED_HONEYPOT=false`), `backend/services/live_feed.py` polls SQLite every second for newly inserted rows and broadcasts them over WebSocket.

## Engine Independence
`engine/` never imports `backend/`. It communicates with storage strictly through the abstract `EventSink` interface (`engine/events/storage_interface.py`).
