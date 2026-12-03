# HoneyPot — Modular Python Web Honeypot & Attack Monitoring System

A local-first, low-interaction HTTP & decoy-port honeypot written in Python, paired with a FastAPI management API, SQLite (WAL mode) persistence, real-time WebSocket live feed, and a React dashboard.

> **Legal & Ethical Notice:** Only run and test this project against `127.0.0.1` or an isolated lab VM you own. Never expose it beyond localhost before completing every item in [`docs/security-isolation.md`](docs/security-isolation.md).

---

## Architecture

The system cleanly separates the untrusted decoy listener from the management plane:

1. **Detection Engine (`engine/`):** Standalone Python package with zero imports from `backend/`.
   - **Collectors & Normalizer:** `engine/collectors/request_collector.py` builds immutable `RequestContext` objects, enforces size caps, and redacts `Authorization`, `Cookie`, `X-API-Key`, and password-like fields before any detection or storage occurs. `engine/core/normalizer.py` & `engine/core/inspection.py` perform bounded multi-round URL decoding, Unicode NFKC normalization, and location-tagged extraction.
   - **9 Attack Categories:**
     - `directory_enumeration` (`engine/detectors/directory_enum.py`)
     - `endpoint_enumeration` (`engine/detectors/endpoint_enum.py`)
     - `sql_injection` (`engine/detectors/sql_injection.py`)
     - `xss` (`engine/detectors/xss.py`)
     - `path_traversal` (`engine/detectors/path_traversal.py`)
     - `command_injection` (`engine/detectors/command_injection.py`)
     - `brute_force` (`engine/detectors/brute_force.py`)
     - `suspicious_request` (`engine/detectors/suspicious_request.py`)
     - `port_scan` (`engine/network/port_scan_detector.py` + `connection_monitor.py`)
   - **Behavioural & Session Analysis (`engine/analyzers/`):** `BehaviorAnalyzer`, `AutomationAnalyzer`, and `SessionAnalyzer` compute bounded scores and session counts attached to `SecurityEvent` metadata by `EventProcessor`.
   - **Decoy Listener (`engine/server/`):** `HoneypotHTTPServer` + `RequestHandler` + `ResponseSimulator` serve believable static responses immediately without waiting for database writes and never execute attacker input.

2. **Management Backend (`backend/`):**
   - **Storage (`backend/database/`):** Async SQLAlchemy 2 + SQLite in WAL mode (`alembic/` migrations). `BackendEventSink` decouples engine writes via a bounded `asyncio.Queue`.
   - **REST API & WebSocket (`backend/api/`):** Authenticated endpoints (`/api/events`, `/api/statistics`, `/api/attackers`, `/api/detectors`, `/api/system/status`, `/api/auth/*`) plus `/ws/events` real-time streaming backed by `ws_manager` and `backend/services/live_feed.py` (SQLite polling for two-process mode).

3. **Frontend Dashboard (`frontend/`):**
   - React + Vite dashboard with Dashboard, Live Events Explorer & Inspector Modal, Attackers Analysis, Analytics, and System Status pages.

---

## Quick Start (Local Development)

### 1. Python Environment
```bash
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
# .\.venv\Scripts\Activate.ps1

pip install -r requirements.txt -r requirements-dev.txt
```

### 2. Configuration
Copy `.env.example` to `.env` and ensure non-placeholder secrets are set:
```bash
cp .env.example .env
```
Key settings: `API_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `HONEYPOT_HOST=127.0.0.1`, `HONEYPOT_PORT=8080`, `MANAGEMENT_HOST=127.0.0.1`, `MANAGEMENT_PORT=8000`, `ENABLE_DECOY_PORTS=false`.

### 3. Run in Development Mode
Starts the management API (and embedded honeypot listener on port `8080`):
```bash
python -m scripts.run_all
```

Or run the **strict two-process architecture**:
```bash
# Terminal 1 — Standalone honeypot process
python -m scripts.run_honeypot

# Terminal 2 — Management API process (loopback only)
EMBEDDED_HONEYPOT=false uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

### 4. Start the React Dashboard
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` and sign in with `ADMIN_USERNAME` / `ADMIN_PASSWORD` from `.env` (or register the initial admin account on `/api/auth/signup`).

### 5. Simulate Local Probes or Seed Demo Data
```bash
# Send harmless local test probes against 127.0.0.1:8080
python -m scripts.simulate_attacks --host 127.0.0.1 --port 8080

# Optional: seed sample events into SQLite
python -m scripts.seed_demo_data

# Retention pruning (delete events older than 30 days)
python -m scripts.prune_old_events --days 30
```

---

## Testing & Linting

```bash
# Run full test suite
pytest tests/ -v

# Lint and format check
ruff format --check engine tests
ruff check engine backend tests

# Build frontend production bundle
cd frontend && npm run build
```

---

## Documentation & Deployment
- [`docs/architecture.md`](docs/architecture.md) — Two-process design and engine isolation
- [`docs/api-documentation.md`](docs/api-documentation.md) — REST and WebSocket endpoints
- [`docs/detection-rules.md`](docs/detection-rules.md) — Signature rules, false positives, and known limits
- [`docs/security-isolation.md`](docs/security-isolation.md) — Isolation layers and pre-exposure checklist
- [`docs/demo-scenarios.md`](docs/demo-scenarios.md) — Local walkthrough commands
- [`deploy/`](deploy/honeypot.service) — `honeypot.service`, `honeypot-api.service`, and `nftables.conf`
