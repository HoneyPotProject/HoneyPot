# HoneyGrid — Modular Python Honeypot & Attack Monitoring System

A local-first, **low-interaction HTTP & decoy-port honeypot** paired with a standalone detection engine, FastAPI management API, WebSocket live feed, and custom dark-telemetry React SOC dashboard.

> **Authorized & Educational Use Only:** Test only against `127.0.0.1` or an isolated lab VM you own. Never execute attacker input, never expose real host files, and never publish beyond localhost until every check in [docs/security-isolation.md](docs/security-isolation.md) is satisfied.

---

## Architecture Overview

1. **Standalone Detection Engine (`engine/`)** — Zero dependencies on `backend/`.
   - **Core:** Immutable `RequestContext`, `DetectionResult`, `Severity`/`AttackCategory` enums, `DetectionEngine` with fault isolation, bounded `normalize()`, and LRU-bounded `SlidingWindowStore`.
   - **Collectors & Inspection:** `request_collector.py` validates source IPs and redacts `Authorization`, `Cookie`, and password/token fields before events exist; `inspection.py` extracts bounded normalized slices across path, query, headers, and body.
   - **8 HTTP Detectors + Port Scan Monitor:**
     - `directory_enum` (`/.env`, `/.git/config`, `/admin`, etc.)
     - `endpoint_enum` (distinct paths per source in a sliding window)
     - `sql_injection` (UNION, tautologies, comments, stacked queries, time-based)
     - `xss` (`<script>`, event handlers, `javascript:` scheme, single-pass HTML entities)
     - `path_traversal` (`../`, `..\`, double-encoded, OS targets)
     - `command_injection` (shell operators + command tokens — pattern match only)
     - `brute_force` (repeated login POSTs per source IP)
     - `suspicious_request` (unusual methods, oversized URLs/headers, control chars, conflicting length headers, scanner hints)
     - `port_scan` + `ConnectionMonitor` (decoy TCP listeners on ports `2121`, `2222`, `3307`, `8081`, `8443`)
   - **Analyzers:** `BehaviorAnalyzer` (0–100 activity score), `AutomationAnalyzer` (0.0–1.0 timing/rate score), and `SessionAnalyzer` (idle-gap session tracking), wired through `RequestHandler` into `EventProcessor`.

2. **Management Backend (`backend/`)**
   - FastAPI + SQLAlchemy 2 (async SQLite in WAL mode with `busy_timeout=5000`) + Alembic migrations.
   - REST endpoints (`/api/health`, `/api/auth/*`, `/api/events`, `/api/events/{id}`, `/api/events/export`, `/api/statistics/*`, `/api/attackers/*`, `/api/detectors`, `/api/system/status`).
   - Real-time WebSocket stream (`/ws/events`) via `WebSocketManager` + `LiveFeedPoller` (SQLite polling for two-process deployments).

3. **HoneyGrid React Dashboard (`frontend/`)**
   - **Overview** (`DashboardPage`): KPIs, 24h detection pulse SVG chart, severity ring, category bars, top targets, recent events.
   - **Live Feed** (`LiveMonitoringPage`): WebSocket stream with pause/resume, severity filter, bounded 200-row buffer, exponential backoff reconnect.
   - **Events Explorer** (`EventsPage`): Search, filters, pagination, CSV export, and slide-over **Event Detail Drawer** with redacted evidence and analyst annotations.
   - **Observed Sources** (`AttackersPage` & `AttackerDetailPage`): Per-IP breakdown with explicit *"Observed source IP is not identity"* guidance.
   - **Analytics** (`AnalyticsPage`): Time-window selector (`24h`/`72h`/`7d`), timeline chart, 24h UTC activity profile, top targets & sources.
   - **System & Detectors** (`SystemPage`): Queue metrics, listener & DB status, detector registry.

---

## Quick Start (Local Development)

### 1. Python Environment
```bash
python -m venv .venv
# Linux / macOS:
source .venv/bin/activate
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env
```
Edit `.env` if needed (keep `HONEYPOT_HOST=127.0.0.1` and `MANAGEMENT_HOST=127.0.0.1`, and never use placeholder secrets).

### 2. Run Backend + Honeypot Listener
- **Two-process mode (recommended, matches production):**
  ```bash
  python -m scripts.run_all
  ```
  *(Or run `python -m scripts.run_honeypot` and `HONEYPOT_DISABLE_EMBEDDED=true uvicorn backend.main:app --host 127.0.0.1 --port 8000` in separate terminals.)*
- **Single-process dev mode:**
  ```bash
  uvicorn backend.main:app --host 127.0.0.1 --port 8000
  ```

### 3. Run the Frontend Dashboard
```bash
cd frontend
npm install
npm run dev
```
Open `http://127.0.0.1:5173` and sign in using your `.env` credentials (`ADMIN_USERNAME` / `ADMIN_PASSWORD`), `API_KEY`, or first-time Admin Setup.

### 4. Send Local Test Probes or Seed Demo Data
```bash
# Send harmless local probes to 127.0.0.1:8080
python -m scripts.simulate_attacks --host 127.0.0.1 --port 8080

# Or populate sample rows directly in SQLite
python -m scripts.seed_demo_data

# Prune events older than 30 days
python -m scripts.prune_old_events --days 30
```

---

## Testing & Linting

```bash
# Format & lint Python engine + tests
ruff format engine tests/engine
ruff check engine tests/engine

# Run full pytest suite (Linux / CI)
pytest tests/ -v

# Build & lint frontend
cd frontend && npm run lint && npm run build
```

---

## Documentation & Hardening
- [Architecture](docs/architecture.md)
- [API Documentation](docs/api-documentation.md)
- [Detection Rules & Known Limits](docs/detection-rules.md)
- [Security & Isolation](docs/security-isolation.md)
- [Demo Scenarios](docs/demo-scenarios.md)
- Systemd & firewall templates: `deploy/honeypot.service`, `deploy/honeypot-api.service`, `deploy/nftables.conf`
