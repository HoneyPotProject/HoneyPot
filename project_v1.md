# HONEYPOT // STARBASE — Project Technical Report (`project_v1.md`)

> **Document Version:** `1.0`  
> **Project:** Modular Python Honeypot & Security Operations Dashboard  
> **Scope Completed:** All Sections Complete (Sections 1–4)

---

## Maintenance Guide (How to Keep This Report Updated)

This document is organized into modular feature blocks and lookup tables so new capabilities can be documented cleanly without rewriting existing sections:

1. **Add 1 row** to the **Feature Registry** table below with a unique ID (e.g., `F-07`).
2. **Add a feature subsection or table row** under **Section 2** using the [New Feature Template](#new-feature-template-copy-paste).
3. **Update Sections 3 & 4** (architecture flow and file-level data flow) once completed.

### Feature Registry

| ID | Feature / Subsystem | Status | Primary Layer | Key Entry Point |
| :--- | :--- | :--- | :--- | :--- |
| `F-01` | Decoy HTTP & TCP Trap Listeners | Active | `engine/server`, `engine/network` | `engine/server/http_server.py` |
| `F-02` | Multi-Detector Threat Engine (9 Detectors + 3 Analyzers) | Active | `engine/core`, `engine/detectors`, `engine/analyzers` | `engine/core/engine.py` |
| `F-03` | Bounded Async Event Queue & Persistence | Active | `backend/integration`, `backend/database` | `backend/integration/engine_adapter.py` |
| `F-04` | Authenticated REST API & WebSocket Stream | Active | `backend/api`, `backend/middleware` | `backend/main.py` |
| `F-05` | STARBASE Operations Console (React UI) | Active | `frontend/src` | `frontend/src/App.jsx` |
| `F-06` | Attack Probe Simulator & Test Suite | Active | `scripts/`, `tests/` | `scripts/simulate_attacks.py` |

---

## 1. What Is This Project?

**HONEYPOT // STARBASE** is a self-hosted, modular **HTTP & TCP cyber deception honeypot** paired with a **FastAPI management backend** and a **real-time React Security Operations Center (SOC) dashboard**.

It works by exposing lightweight decoy network services that look like attractive administrative or vulnerable targets (for example `/login`, `/admin`, `/wp-admin`, `/.env`, or unused TCP ports). Every incoming probe is safely normalized, evaluated by multiple signature-based and behavioral detectors, consolidated into structured security events, persisted to an async SQLite database, and streamed immediately to connected analysts over WebSockets.

### Core Design Principles & Safety Boundaries

- **Strict Payload Isolation (No Execution):** Attacker-supplied paths, headers, query parameters, and bodies are never executed, evaluated dynamically, or used to access host files. The decoy server returns static, pre-built HTTP responses ([`engine/server/response_simulator.py`](engine/server/response_simulator.py)), and the frontend renders all attacker-controlled strings strictly as plain text.
- **Fault-Isolated Detection Pipeline:** Each detector runs inside exception boundaries inside [`DetectionEngine.analyze()`](engine/core/engine.py); if one detector fails, remaining detectors continue evaluating the request.
- **Clean Dependency Direction:** The `engine/` package has zero dependency on `backend/` or FastAPI. Integration happens strictly across the abstract `EventSink` interface ([`engine/events/storage_interface.py`](engine/events/storage_interface.py)) implemented by [`BackendEventSink`](backend/integration/event_sink.py).
- **Honest Telemetry & Attribution:** Dashboard metrics, timeline charts, live event radar pings, and source IP profiles reflect real persisted or streamed events only—no fabricated metrics or synthetic activity. Source addresses are labeled **observed source IP** rather than verified attribution.
- **Fail-Fast Configuration:** [`backend/config.py`](backend/config.py) loads all runtime secrets and ports strictly from `.env` with no silent security defaults, rejecting placeholder credentials at startup.

### Technology Stack Snapshot

| Layer | Technologies & Libraries | Purpose |
| :--- | :--- | :--- |
| **Decoy Engine** | Python `>=3.11`, `asyncio` raw TCP/HTTP handling, regex rules, in-memory sliding windows | Accepts decoy connections, normalizes inputs, detects attacks, and runs behavioral analyzers |
| **Backend API** | FastAPI, Uvicorn, Pydantic v2, `pydantic-settings` | Composition root, REST endpoints, cookie/API-key auth, rate limiting, and `/ws/events` WebSocket |
| **Database** | SQLAlchemy (async), `aiosqlite`, SQLite (`data/database/honeypot.db`), Alembic | Stores security events, aggregated source IP stats, analyst triage notes, users, and audit logs |
| **Frontend UI** | React 19, Vite, JavaScript (`.jsx`), CSS Modules, `react-router-dom`, `lucide-react` | Full SOC dashboard, live event stream, deep-linked forensic inspector, analytics, and system view |
| **Verification & Demo** | `pytest`, `pytest-asyncio`, `httpx`, `eslint`, `scripts/simulate_attacks.py` | Unit/engine/security/integration tests, frontend linting/builds, and safe local probe generation |

### High-Level Repository Structure

```text
HoneyPot/
├── alembic/              # Database schema migrations
├── backend/              # FastAPI app, REST/WS routes, auth, ORM models, queue worker
├── data/                 # Runtime SQLite database directory
├── docs/                 # Supplemental design and integration notes
├── engine/               # Standalone honeypot HTTP/TCP listeners, detectors, analyzers, rules
├── frontend/             # React + Vite SOC web application (HONEYPOT // STARBASE)
├── scripts/              # Server runner (run_all.py) and probe generator (simulate_attacks.py)
└── tests/                # Unit, engine, security boundary, and end-to-end integration tests
```

---

## 2. What It Can Do

Capabilities are grouped by subsystem so new features can be slotted into the appropriate module.

### 2.1 Decoy Trap Listeners (`F-01`)

- **Fake HTTP Target Server (`HONEYPOT_PORT`, default `8080`):**
  - Accepts raw HTTP requests over `asyncio` streams and normalizes paths/encodings before inspection.
  - Serves convincing static decoy responses via [`simulate_response()`](engine/server/response_simulator.py):
    - `200 OK` HTML login form on `/login`, `/wp-login.php`, `/signin`
    - `403 Forbidden` admin portal denial on `/admin`, `/administrator`, `/wp-admin`, `/cpanel`, `/manager`
    - `200 OK` trap `robots.txt` advertising sensitive paths on `/robots.txt`
    - `404 Not Found` fallback Apache-styled page for other paths
- **Multi-Port TCP Decoy Monitor (`ENABLE_DECOY_PORTS`):**
  - Optionally binds extra TCP listeners (default ports `2222`, `2121`, `3307`, `8081` in [`ConnectionMonitor`](engine/network/connection_monitor.py)) to catch port sweeps and non-HTTP reconnaissance.

### 2.2 Threat Detection & Behavioral Analysis (`F-02`)

[`backend/main.py`](backend/main.py) registers **9 specialized detectors** and **3 stateful analyzers**:

#### Registered Detectors

| Detector (`name`) | Mode | What It Detects | Module |
| :--- | :--- | :--- | :--- |
| `directory_enumeration` | Stateless | Probing of sensitive/admin/backup paths (`/.env`, `/.git`, `/wp-admin`, backups, etc.) | [`engine/detectors/directory_enum.py`](engine/detectors/directory_enum.py) |
| `sql_injection` | Stateless | SQL injection patterns (`UNION SELECT`, boolean tautologies, comment/quote probes) | [`engine/detectors/sql_injection.py`](engine/detectors/sql_injection.py) |
| `xss` | Stateless | Cross-site scripting payloads (`<script>`, inline event handlers, JS URIs) | [`engine/detectors/xss.py`](engine/detectors/xss.py) |
| `path_traversal` | Stateless | Directory climbing & sensitive file reads (`../`, encoded `..%2f`, `/etc/passwd`) | [`engine/detectors/path_traversal.py`](engine/detectors/path_traversal.py) |
| `command_injection` | Stateless | Shell metacharacters combined with OS command names | [`engine/detectors/command_injection.py`](engine/detectors/command_injection.py) |
| `suspicious_request` | Stateless | Unusual HTTP methods (`TRACE`, etc.), known scanner `User-Agent`s (e.g., `sqlmap`), missing `Host` header, oversized URLs | [`engine/detectors/suspicious_request.py`](engine/detectors/suspicious_request.py) |
| `brute_force` | Stateful | Repeated `POST` login bursts from a source IP within a sliding window | [`engine/detectors/brute_force.py`](engine/detectors/brute_force.py) |
| `endpoint_enumeration` | Stateful | High-velocity probing of many distinct URL paths from one source IP | [`engine/detectors/endpoint_enum.py`](engine/detectors/endpoint_enum.py) |
| `port_scan` | Stateful | Source IP connection sweeps across multiple decoy TCP ports within a time window | [`engine/network/port_scan_detector.py`](engine/network/port_scan_detector.py) |

#### Stateful Context Analyzers

| Analyzer | Capability | Module |
| :--- | :--- | :--- |
| `BehaviorAnalyzer` | Computes per-IP behavioral risk score over a sliding event window | [`engine/analyzers/behavior.py`](engine/analyzers/behavior.py) |
| `AutomationAnalyzer` | Estimates bot/script automation likelihood from request cadence and `User-Agent` | [`engine/analyzers/automation.py`](engine/analyzers/automation.py) |
| `SessionAnalyzer` | Groups requests into logical attacker sessions by source IP, cookie fingerprint, and idle gap | [`engine/analyzers/session_analyzer.py`](engine/analyzers/session_analyzer.py) |

### 2.3 Event Consolidation, Queueing & Storage (`F-03`)

- **Detection Merging:** When multiple detectors trigger on one request, [`EventProcessor`](engine/events/event_processor.py) selects the dominant severity/category, averages confidence, preserves all triggered detector names and human-readable reasons, and merges structured evidence and analyzer metadata into one `SecurityEvent`.
- **Non-Blocking Bounded Queue:** Incoming events are placed onto a bounded `asyncio.Queue` (`EVENT_QUEUE_SIZE`) via `put_nowait()`. Overflow drops are counted and logged rather than blocking or crashing the decoy listener.
- **Persistent Database Entities ([`backend/database/models.py`](backend/database/models.py)):**
  - `security_events`: Full event record, timestamps stored in UTC, detector names, reasons, evidence JSON, target, HTTP method, path, request ID, and metadata.
  - `source_observations`: Aggregated per-IP counters (`first_seen`, `last_seen`, `total_events`, `last_category`, category/severity breakdown maps).
  - `analyst_annotations`: Investigation status (`new`, `under_review`, `reviewed`, `false_positive`) and analyst notes attached to events.
  - `users` & `audit_log`: Dashboard operator accounts and security audit entries.

### 2.4 Backend REST API & Live Streaming (`F-04`)

- **Authentication & Access Control ([`backend/auth.py`](backend/auth.py), [`backend/api/routes/auth.py`](backend/api/routes/auth.py)):**
  - Initial administrator signup (`POST /api/auth/signup`), automatically locked (`403`) once the first operator exists.
  - Cookie-backed signed sessions (`/api/auth/login`, `/api/auth/logout`, `/api/auth/me`) plus `X-API-Key` support for headless clients and tests.
  - Sliding-window per-IP rate limiting for auth (`AUTH_RATE_LIMIT_PER_MINUTE`) and API routes (`API_RATE_LIMIT_PER_MINUTE`).
- **Events & Triage API ([`backend/api/routes/events.py`](backend/api/routes/events.py)):**
  - Paginated querying (`GET /api/events`) with filtering by `source_ip`, `severity`, `attack_category`, `start_time`, `end_time`, case-insensitive multi-field `search`, and multi-column sorting (`timestamp`, `severity`, `confidence`, `source_ip`, `attack_category`, `path`).
  - Single-event inspection (`GET /api/events/{event_id}`) including correlated prior events from the same source IP and analyst notes.
  - Analyst annotation creation (`POST /api/events/{event_id}/annotation`) and filtered CSV export (`GET /api/events/export`).
- **Source IP Intelligence ([`backend/api/routes/attackers.py`](backend/api/routes/attackers.py)):**
  - Lists observed source IPs (`/api/attackers`), per-IP profile summary (`/api/attackers/{ip}`), per-IP event history (`/api/attackers/{ip}/events`), and hourly activity timeline (`/api/attackers/{ip}/timeline`).
- **Statistics, Detectors & System Health:**
  - Summary KPIs, category/severity distributions, hourly timeline, top targets, and top observed source IPs (`/api/statistics*`).
  - Registered detector inventory and hit counters (`/api/detectors`, `/api/detectors/{name}`).
  - Public liveness probe (`/api/health`) and authenticated engine/queue/DB/WebSocket diagnostics (`/api/system/status`, `/api/system/metrics`).
- **Real-Time WebSocket Broadcast ([`backend/api/websockets/events.py`](backend/api/websockets/events.py)):**
  - Authenticated `/ws/events` (and `/ws`) pushes newly persisted events immediately to connected UI clients, with 30-second keepalive pings.

### 2.5 STARBASE Operations Dashboard (`F-05`)

- **Shell, Navigation & Accessibility ([`PageLayout.jsx`](frontend/src/components/layout/PageLayout.jsx)):**
  - Sticky 56px top navbar with sliding active indicator, live backend health & WebSocket status dot, terminal-style interactive breadcrumb bar with sibling dropdowns, `Cmd/Ctrl+K` Command Palette, View Transitions between routes, 3D starfield forward-warp canvas backdrop (`StarfieldParallax`), optional skippable boot sequence, toast notifications, and an in-memory **Reduce effects** toggle respecting `prefers-reduced-motion`.
- **Dashboard (`/dashboard`):**
  - 4 interactive KPI `StatCard`s (flipping to secondary real metrics on click/Enter), vector category chip breakdown, live WebSocket-driven **Sector Radar** (`ThreatRadar`), engine telemetry card, and recent intercepted events table.
- **Events Explorer (`/events` & `/events/:eventId`):**
  - Debounced (`250ms`), race-safe multi-field search bar (`IP`, `path`, `category`, `method`, `severity`, `reason`, `event_id`), severity filter pills with sliding highlight, category dropdown, sortable columns with reversible direction toggle, Table and Card Grid layouts, scroll-driven entry/exit row animations (CSS `view(block)` + `IntersectionObserver` fallback), live WebSocket row prepend with severity flash (capped at `200` rows), and filtered CSV download.
  - Clicking any row opens a deep-linkable **Forensic Event Inspector** (`/events/:eventId`) with keyboard `Prev`/`Next` 3D card navigation, `Detections & Context`, `Payload & Evidence` (wrap/copy JSON + cURL export), `Related Activity`, and `Analyst Triage` note submission.
- **Observed Attackers (`/attackers` & `/attackers/:ip`):**
  - Lists observed source IPs with total detections, category breakdown, severity distribution, and dedicated per-IP dossier page with event timeline.
- **Analytics (`/analytics`) & System (`/system`):**
  - Interactive 24-hour SVG event timeline with hover tooltips, severity distribution, top targeted paths, top source IPs, runtime queue utilization, and live detector table.

### 2.6 Simulation, Startup & Automated Testing (`F-06`)

- **Local Attack Simulator ([`scripts/simulate_attacks.py`](scripts/simulate_attacks.py)):**
  - Sends safe, non-executing probe payloads against a local/owned honeypot across 7 selectable scenarios: `normal` (false-positive sanity traffic), `directory`, `injection`, `login`, `enumeration`, `suspicious`, and `portsweep`. Refuses non-local/non-private hosts unless `--i-own-this-host` is passed.
- **Startup Script ([`scripts/run_all.py`](scripts/run_all.py)):**
  - Launches Uvicorn on `MANAGEMENT_HOST:MANAGEMENT_PORT` (or `PORT` on hosted environments), automatically bringing up the honeypot server in FastAPI lifespan.
- **Automated Test Suite (`tests/`):**
  - Covers unit behavior (detectors, auth, UTC timestamps, event processor, queue overflow), engine core/normalizer/false-positive checks (`test_legit_traffic.py`), security boundaries (`test_auth_boundaries.py`), and end-to-end HTTP + WebSocket pipeline integration (`test_e2e_pipeline.py`, `test_api.py`, `test_websocket.py`).

---

### New Feature Template (Copy-Paste)

When adding a new feature to the project, copy this block into **Section 2** and register its ID in the **Feature Registry**:

```markdown
### 2.X <Feature Name> (`F-XX`)

- **Summary:** <1–2 sentences on what it enables.>
- **Key Files:** [`path/to/module`](path/to/module)
- **API / Route / CLI Entry:** <Endpoint, frontend route, or script command>
- **Capabilities:**
  - <Bullet 1>
  - <Bullet 2>
```

---

## 3. How It Is Working

This section explains the runtime mechanics end-to-end—from process boot, raw socket collection, normalization, and detection through async persistence, WebSocket broadcasting, security enforcement, and frontend state synchronization.

```text
  [Untrusted Probe] ──TCP/HTTP──► HoneypotHTTPServer (port 8080)
                                        │
                                        ▼
                                 RequestHandler.handle()
                                  ├─► RequestCollector.collect() ──► build_context() + redact secrets
                                  ├─► DetectionEngine.analyze(ctx) ──► 9 detectors (fault-isolated)
                                  ├─► EventProcessor.process(ctx, results) ──► merge + analyzers
                                  │         │
                                  │         ▼
                                  │   BackendEventSink.save() ──► asyncio.Queue (bounded)
                                  └─► simulate_response(path) ──► fake 200/403/404 HTTP bytes
                                                                          │
                                                                          ▼
  [React STARBASE UI] ◄──WS /ws/events── ws_manager.broadcast() ◄── EventService ◄── _worker_loop()
         │                                                               │
         └──────────────────────── REST /api/* ──────────────────────────┴──► SQLite (aiosqlite)
```

---

### 3.1 Configuration, Composition Root & Startup Lifecycle

1. **Fail-Fast Configuration ([`backend/config.py`](backend/config.py)):**
   - At import time, `Settings()` reads `.env` at the repository root (`ENV_FILE`) using `pydantic-settings`.
   - Every key (`API_KEY`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `SESSION_TTL_SECONDS`, `DATABASE_URL`, `HONEYPOT_HOST`, `HONEYPOT_PORT`, `MANAGEMENT_HOST`, `MANAGEMENT_PORT`, `CORS_ORIGINS`, `EVENT_QUEUE_SIZE`, `LOG_LEVEL`, `ENABLE_DECOY_PORTS`, `AUTH_RATE_LIMIT_PER_MINUTE`, `API_RATE_LIMIT_PER_MINUTE`) is mandatory—missing values raise a validation error and prevent startup.
   - `_reject_placeholders()` rejects `API_KEY`, `ADMIN_PASSWORD`, or `SESSION_SECRET` if they start with `change` or `dev-` or equal `admin`.
2. **Module-Level Composition ([`backend/main.py`](backend/main.py)):**
   - Instantiates `engine_config = EngineConfig()`, `detection_engine = DetectionEngine()`, `engine_adapter = EngineAdapter(queue_size=settings.EVENT_QUEUE_SIZE)`, and the four stateful trackers (`behavior_analyzer`, `automation_analyzer`, `session_analyzer`, `port_scan_detector`).
   - Registers all 9 detectors into `detection_engine` in order: `DirectoryEnumerationDetector`, `SQLInjectionDetector`, `XSSDetector`, `PathTraversalDetector`, `CommandInjectionDetector`, `SuspiciousRequestDetector`, `BruteForceDetector`, `EndpointEnumerationDetector`, and `port_scan_detector`.
   - Configures FastAPI (`docs_url="/api/docs"`, `redoc_url="/api/redoc"`), registers `RateLimitMiddleware` and `CORSMiddleware`, and mounts all REST and WebSocket routers.
3. **Lifespan Boot Sequence (`lifespan(app)`):**
   - **Step 1 — Database Initialization:** `await init_db()` ([`backend/database/connection.py`](backend/database/connection.py)) ensures the parent directory of the SQLite file exists (`os.makedirs`), imports ORM models, and runs `Base.metadata.create_all` if tables do not yet exist.
   - **Step 2 — Queue & Worker Startup:** `sink = engine_adapter.start(AsyncSessionLocal)` creates `asyncio.Queue(maxsize=settings.EVENT_QUEUE_SIZE)`, resets in-memory counters (`_dropped`, `_errors`, `_processed`), wraps the queue inside `BackendEventSink`, and spawns the background `asyncio.Task` named `"event-worker"` running `_worker_loop`.
   - **Step 3 — Pipeline Wiring:** Builds `EventProcessor(sink=sink, behavior_analyzer=..., automation_analyzer=..., session_analyzer=...)`, then `RequestHandler(engine=detection_engine, processor=processor, config=engine_config)`, then `HoneypotHTTPServer(host, port, handler, config)`.
   - **Step 4 — Decoy Listeners:** Calls `await _honeypot_server.start()` (binding `asyncio.start_server` on `HONEYPOT_HOST:HONEYPOT_PORT`). If `settings.ENABLE_DECOY_PORTS` is `True`, creates `ConnectionMonitor(host=settings.HONEYPOT_HOST, port_scan_detector=port_scan_detector, processor=processor)` and calls `await _connection_monitor.start()` to bind ports `[2222, 2121, 3307, 8081]`.
4. **Graceful Shutdown:**
   - On exit, `lifespan` stops `_connection_monitor` (if started), stops `_honeypot_server` (`server.close()` + `wait_closed()`), and calls `await engine_adapter.stop()`, which cancels the `"event-worker"` task cleanly. *(Note: the in-memory `asyncio.Queue` does not flush to disk on crash; queued items not yet drained at cancellation time are discarded.)*

---

### 3.2 Incoming HTTP Decoy Request & Detection Flow

When a client connects to `HONEYPOT_PORT` (default `8080`):

1. **Socket Read ([`engine/server/request_handler.py`](engine/server/request_handler.py)):**
   - `RequestHandler.handle(reader, writer)` extracts `(source_ip, source_port)` from `writer.get_extra_info("peername")`.
   - Reads up to `65_536` bytes with `asyncio.wait_for(..., timeout=config.request_timeout_seconds)` (default `10.0s`). Empty reads exit immediately; timeouts or exceptions are logged cleanly and the socket always closes in `finally`.
2. **Parsing & Redaction ([`engine/collectors/request_collector.py`](engine/collectors/request_collector.py)):**
   - Splits raw bytes on `\r?\n\r?\n` into header block and body bytes, parses `METHOD TARGET HTTP/...` from line 0, and extracts `Key: Value` headers using `latin-1` decode with replacement.
   - `build_context()` validates and canonicalizes `source_ip` via `normalize_ip()` (unwrapping IPv4-mapped IPv6 addresses like `::ffff:127.0.0.1` -> `127.0.0.1`).
   - Splits `target` on `#` and `?` so `path` stays raw/un-decoded, parses query parameters with `parse_qsl(..., keep_blank_values=True)`, uppercases `method`, caps headers at `max_header_count` (`64`) with lowercase names, and truncates body to `max_body_bytes` (`16_384` bytes, UTF-8 with replacement).
   - **Secret Redaction Before Inspection/Storage:**
     - Header values for `authorization`, `proxy-authorization`, `cookie`, `set-cookie`, and `x-api-key` are replaced with `"[REDACTED]"`.
     - Query parameter values matching `password|passwd|pwd|secret|token|api[_-]?key|credit_card|ssn` (case-insensitive) are replaced with `"[REDACTED]"`.
     - Form (`a=1&password=...`) and JSON (`"password": "..."`) values in the body are masked via `_FORM_SECRET` and `_JSON_SECRET` regexes while keeping field names intact.
   - Produces an immutable `RequestContext` stamped with `datetime.now(UTC)` and a UUID `request_id`.
3. **Fault-Isolated Detection ([`engine/core/engine.py`](engine/core/engine.py)):**
   - `DetectionEngine.analyze(ctx)` iterates sequentially over registered detectors where `detector.enabled` is `True`.
   - Each `detector.analyze(ctx)` call runs inside `try/except Exception`. On exception, the failure is logged with `detector.name` and `request_id` while remaining detectors still execute.
   - If a detector returns one or more `DetectionResult` objects, `detector.detection_count` increments by `len(results)` and results are appended to `collected`.
4. **How Each Detector Evaluates `ctx`:**
   - **Normalization (`PatternDetector`, `DirectoryEnumerationDetector`):** [`normalize()`](engine/core/normalizer.py) caps strings at `MAX_INPUT_LENGTH = 8192`, performs up to `3` rounds of `unquote` (stopping early when unchanged) to defeat double/triple URL encoding, strips null bytes (`\x00`), applies Unicode `NFKC` normalization to collapse homoglyphs, collapses whitespace runs to one space, and lowercases—deliberately **not** resolving `..` segments so path traversal detectors still catch `../`.
   - **Stateless Signature Detectors ([`PatternDetector`](engine/detectors/pattern_detector.py)):** `SQLInjectionDetector`, `XSSDetector`, `PathTraversalDetector`, and `CommandInjectionDetector` inspect `[context.path] + non-redacted query keys/values + context.body`, testing every normalized target against compiled `PatternRule` regexes (deduplicated per rule name, evidence truncated to 200 chars).
   - **`DirectoryEnumerationDetector`:** Normalizes the URL path (stripping trailing `/`), matching exact or prefix rules from `PATH_RULES`.
   - **`SuspiciousRequestDetector`:** Independently checks four conditions: `method in UNUSUAL_METHODS`, scanner `User-Agent` matching `KNOWN_SCANNERS`, missing `"host"` header, and `len(context.path) > config.max_url_length` (`2048`).
   - **`BruteForceDetector` ([`engine/detectors/brute_force.py`](engine/detectors/brute_force.py)):** Only inspects `POST` requests to login-like paths (`/login`, `/wp-login.php`, `/admin/login`, `/api/auth/login`, `/auth`, `/signin`, or paths containing `/login`/`signin`). Prunes per-IP timestamps older than `60s`, evicts the oldest tracked IP if `> 10_000` sources, and triggers at `>= 5` attempts (`Severity.MEDIUM`, confidence `0.85`).
   - **`EndpointEnumerationDetector` ([`engine/detectors/endpoint_enum.py`](engine/detectors/endpoint_enum.py)):** Tracks `(timestamp, path)` deques per IP over a `60s` sliding window (bounded at `10_000` IPs) and triggers when distinct paths reach `>= 15` (`Severity.MEDIUM`, confidence `0.75`).
5. **Decoy HTTP Response Generation ([`engine/server/response_simulator.py`](engine/server/response_simulator.py)):**
   - Regardless of whether detections fired, `RequestHandler.handle()` calls `simulate_response(ctx.path, ctx.method)`, writes raw HTTP/1.1 bytes (`Server: Apache/2.4.52 (Ubuntu)`, `Connection: close`) back on the socket, drains, and closes.

---

### 3.3 Decoy TCP Port Sweep Tracking

When `ENABLE_DECOY_PORTS=true`:
1. `ConnectionMonitor.start()` opens `asyncio` TCP servers on `[2222, 2121, 3307, 8081]` (catching permission/port-in-use warnings per port without failing boot).
2. Whenever a client connects to one of those ports, `_handle_client()` extracts `source_ip`, logs the connection, calls `port_scan_detector.record_connection(source_ip, port)` (pruning timestamps older than `port_scan_window_seconds = 30s` and appending `(now, port)`), sleeps `0.1s`, and closes the socket.
3. **Current Implementation Note:** `_handle_client()` records port probes into `PortScanDetector._port_attempts` and does not invoke `processor.process()` directly; `PortScanDetector.analyze(context)` checks whether `len(distinct_ports) >= 5` inside the 30s window whenever an HTTP request from that IP is later analyzed by `DetectionEngine`.

---

### 3.4 Consolidation, Async Queue Worker, Persistence & Live Broadcast

1. **Event Merging & Analyzer Enrichment ([`engine/events/event_processor.py`](engine/events/event_processor.py)):**
   - If `results` is non-empty, `EventProcessor.process(ctx, results)` picks the dominant `DetectionResult` by `(_SEVERITY_WEIGHT[severity], confidence)` where `CRITICAL=5 > HIGH=4 > MEDIUM=3 > LOW=2 > INFO=1`.
   - Computes `confidence = round(sum(r.confidence) / len(results), 4)`, collects non-empty `reasons` and `detector_names`, and merges `evidence` dictionaries/strings.
   - Calls optional stateful analyzers under individual `try/except` guards to populate `metadata`:
     - `behavior_analyzer.score(ctx.source_ip)` -> `metadata["behavior_score"]`
     - `automation_analyzer.likelihood(ctx.source_ip, user_agent)` -> `metadata["automation_likelihood"]`
     - `session_analyzer.process(ctx.source_ip, cookie)` -> `metadata["session_id"]` (keyed by IP or `ip:md5(cookie)[:8]`, grouping events within `idle_gap_seconds = 1800`)
   - Creates `SecurityEvent` with a fresh UUID `event_id` and awaits `self.sink.save(event)`.
2. **Non-Blocking Enqueue ([`backend/integration/event_sink.py`](backend/integration/event_sink.py)):**
   - `BackendEventSink.save()` calls `self._queue.put_nowait(event)` so the decoy server never blocks on SQLite I/O.
   - If the queue reaches `EVENT_QUEUE_SIZE`, `asyncio.QueueFull` increments `_dropped[0]` and logs a warning without raising.
3. **Background Worker Drain ([`backend/integration/engine_adapter.py`](backend/integration/engine_adapter.py)):**
   - `_worker_loop()` blocks on `await self._queue.get()`.
   - Converts the engine `SecurityEvent` into a plain dictionary via `to_db_dict(engine_event)` (unwrapping `Enum.value` for `attack_category` and `severity`), preventing database/API layers from holding engine classes.
   - Opens a fresh async session (`async with session_factory() as session:`) and invokes `EventService(session).persist_and_broadcast(event_dict)`.
   - Increments `_processed[0]` and updates `_last_event_id` on success, or `_errors[0]` on failure, then marks `self._queue.task_done()`. Worker exceptions are caught and logged so a bad record never terminates the worker loop.
4. **Atomic DB Commit Before WebSocket Broadcast ([`backend/services/event_service.py`](backend/services/event_service.py)):**
   - Inside a single DB transaction, calls:
     1. `EventRepository.create(session, event_dict)` — inserts `SecurityEventModel` row (JSON-encoding arrays/dicts into `Text` columns).
     2. `SourceRepository.upsert(session, source_ip, event_dict)` — creates or updates the IP's `SourceObservationModel` row (`last_seen`, `total_events += 1`, `last_category`, JSON maps `category_counts` and `severity_counts`).
     3. `await session.commit()` — rolls back and returns `False` on error, **skipping** WebSocket broadcast so dashboards never show unpersisted events.
   - After commit succeeds, constructs `{"type": "security_event", "data": {...}}` with UTC ISO-8601 timestamp (`ensure_utc().isoformat()`) and calls `await ws_manager.broadcast(ws_payload)`.
   - [`WebSocketManager.broadcast()`](backend/services/ws_manager.py) serializes JSON once and iterates `list(self._connections)`; any socket raising on `send_text()` is added to `dead` and removed cleanly so other dashboards are unaffected.

---

### 3.5 Security Middleware, Auth & REST Request Lifecycle

1. **Per-IP Rate Limiting ([`backend/middleware/rate_limit.py`](backend/middleware/rate_limit.py)):**
   - `RateLimitMiddleware` intercepts `/api*` and `/ws*` requests except `/api/health`, `/api/docs`, `/api/redoc`, and `/openapi.json`.
   - Tracks sliding `60.0s` timestamp deques keyed by `"{client_host}:{path_without_query}"`.
   - Applies `AUTH_RATE_LIMIT_PER_MINUTE` on `/api/auth/login*` and `API_RATE_LIMIT_PER_MINUTE` elsewhere, returning `429 {"detail": "Rate limit exceeded"}` when full.
2. **Authentication & Password Verification ([`backend/auth.py`](backend/auth.py), [`backend/passwords.py`](backend/passwords.py)):**
   - **Password Hashing:** `hash_password()` generates a 16-byte random salt and derives a 32-byte key with `hashlib.scrypt(..., n=16384, r=8, p=1)`, formatted as `scrypt$16384$8$1$<b64_salt>$<b64_hash>`. `verify_password()` uses `hmac.compare_digest`.
   - **Signup (`POST /api/auth/signup`):** Checks `UserRepository.count_users(db)`; if `> 0`, immediately rejects with `403`. Otherwise creates the admin `UserModel`, writes a `"signup_success"` entry to `audit_log`, and sets an HttpOnly `SameSite=Lax` cookie (`hp_session`).
   - **Login (`POST /api/auth/login`):** Looks up `UserModel` by email (`identifier`); if found, verifies password hash via `verify_password()`. Otherwise checks `authenticate_credentials(identifier, password)` against `.env`'s `ADMIN_USERNAME` / `ADMIN_PASSWORD`. Logs `"login_success"` or `"login_failed"` in `audit_log` and issues `hp_session`.
   - **Session Tokens:** Formatted as `f"{username}|{expiry}|{hmac_sha256_hex}"` signed with `settings.SESSION_SECRET` and valid for `SESSION_TTL_SECONDS`.
   - **Route Protection (`require_auth` & `authenticate_websocket`):** Accepts either a matching `X-API-Key` header / `?api_key=` query param (compared with `hmac.compare_digest` against `settings.API_KEY`) or a valid non-expired `hp_session` cookie.
3. **Database Session Scope (`get_db`):**
   - Every REST endpoint using `Depends(get_db)` receives a session that automatically commits when the handler returns and rolls back on exception.
4. **Search, Querying & Known Telemetry Detail:**
   - [`EventRepository.list_events()`](backend/database/repository.py) ANDs exact filters (`source_ip`, `severity`, `attack_category`, `start_time`, `end_time`) and applies case-insensitive `.ilike()` across `path`, `source_ip`, `detection_reasons`, `attack_category` (including space-to-underscore normalization), `method`, `severity`, `target`, and `event_id`.
   - *Observed Code Note:* In [`backend/api/routes/system.py`](backend/api/routes/system.py), `_collect_status()` computes `engine_running = bool(getattr(detection_engine, "running", False))`, whereas `DetectionEngine` does not define a `.running` attribute (`engine_running` currently reports `False` even when `honeypot_running` is `True`).

---

### 3.6 Frontend Runtime, WebSockets, Transitions & State Management

1. **Application Root ([`frontend/src/App.jsx`](frontend/src/App.jsx)):**
   - Wraps the tree in `EffectsProvider` (in-memory `reduceEffects` state setting `html[data-reduce-effects="true"]`), `ToastProvider`, `BrowserRouter`, and `AuthProvider`.
   - Mounts global layers once: `<StarfieldParallax />` (pure Canvas 2D 3D starfighter forward-warp + perspective horizon grid, DPR capped at `2`, pauses when `document.hidden`), `<ToastStack />`, and `<BootIntro />` (`1050ms` skippable via button/Esc, skipped immediately under `prefers-reduced-motion` or `reduceEffects`).
2. **Session Bootstrap ([`frontend/src/context/AuthContext.jsx`](frontend/src/context/AuthContext.jsx)):**
   - On mount, calls `GET /api/auth/me` (with `credentials: 'include'`). While resolving (`initializing = true`), route guards render `INITIALIZING STARBASE...`; failure sets `user = null` and redirects protected routes to `/auth`.
3. **Shell, Health & Live Stream ([`PageLayout.jsx`](frontend/src/components/layout/PageLayout.jsx), [`useEventStream.js`](frontend/src/hooks/useEventStream.js)):**
   - `PageLayout` polls `/api/health` every `30s`, manages the `Cmd/Ctrl+K` keyboard shortcut for `CommandPalette`, computes terminal breadcrumbs dynamically from `routeConfig.js`, and measures active nav link geometry (`useLayoutEffect`) to slide the bottom highlight bar cleanly via `transform`.
   - `useEventStream` connects via `getEventsWebSocketUrl()` (priority: `VITE_WS_URL` -> derived from `VITE_API_BASE_URL` -> same-origin `/ws/events` proxied by Vite in dev). Handles `{"type": "security_event", "data": ...}`, replies `"pong"` to server `{"type": "ping"}`, stops reconnecting on close code `4001` (`unauthorized`), and otherwise retries with exponential backoff (`1s`, `2s`, `4s`, ... capped at `15s`), triggering `onReconnect` to re-sync missed events via REST.
4. **Direction-Aware Page Transitions ([`frontend/src/utils/viewTransition.js`](frontend/src/utils/viewTransition.js)):**
   - `navigateWithTransition()` compares route depths (`getRouteDepth`) or uses an explicit `forward`/`back`/`sibling` direction, sets `html[data-nav-direction]`, and wraps `navigate()` inside `document.startViewTransition()`, falling back cleanly to instant navigation if unsupported or if reduced motion / `reduceEffects` is active.
5. **Events Explorer & Forensic Inspector Runtime ([`EventsPage.jsx`](frontend/src/pages/events/EventsPage.jsx), [`EventInspectorModal.jsx`](frontend/src/pages/events/EventInspectorModal.jsx)):**
   - **Search & Race Safety:** Search input is debounced (`250ms` via `useDebounce`) with immediate submit on `Enter`; `fetchEvents` uses both an `AbortController` (`signal` passed to `apiRequest`) and a monotonic sequence counter (`fetchSeqRef`) so stale responses never overwrite newer results.
   - **Live Feed Merging:** When viewing page 1 sorted by `timestamp:desc`, incoming WebSocket events passing `matchesActiveFilters` prepend cleanly (capped at `200` rows) with a `2.5s` severity-colored flash badge; when viewing older pages or other sorts, an unobtrusive banner tracks `pendingNewCount` to jump back to live top.
   - **Scroll Animations:** Table rows and card items animate on scroll via native CSS `@supports ((animation-timeline: view()) and (animation-range: entry))` (`animation-timeline: view(block)`) with an automatic `IntersectionObserver` fallback when unsupported.
   - **Deep-Linked Forensic Modal:** Clicking any row navigates to `/events/:eventId`, opening `<dialog closedby="any">`, fetching `GET /api/events/:eventId` (for `related_events`, `annotations`, and `investigation_status`), animating `Prev`/`Next` navigation via Web Animations API 3D card flips, sliding the tab underline via ref measurements, and posting triage updates via `POST /api/events/:eventId/annotation`.

---

## 4. Module-by-Module Breakdown, Data Flow, Display & Storage

> **Dynamic Maintenance Note:** When adding a new file, endpoint, database column, or UI page, append 1 row to the matching sub-table in **4.1** and add a bullet or sub-flow in **4.2–4.4** using the template below.

---

### 4.1 Module & File Inventory (What Each File Does)

#### A. Decoy & Detection Engine (`engine/`)

| File | Responsibility & Purpose |
| :--- | :--- |
| [`engine/core/config.py`](engine/core/config.py) | Defines frozen dataclass `EngineConfig` holding size limits (`max_body_bytes=16384`, `max_url_length=2048`), timeouts (`10.0s`), normalizer caps, sliding-window thresholds, and memory caps (`10,000` tracked IPs). |
| [`engine/core/context.py`](engine/core/context.py) | Defines immutable `RequestContext` wrapping `query_params` and `headers` in `MappingProxyType` so detectors cannot mutate request data. |
| [`engine/core/detection.py`](engine/core/detection.py) | Defines `Severity` (`info`, `low`, `medium`, `high`, `critical`), `AttackCategory` enum (`9` categories), and validated `DetectionResult` (`confidence` in `0.0..1.0`). |
| [`engine/core/normalizer.py`](engine/core/normalizer.py) | Pure `normalize()` anti-evasion cleaner: truncates to `8192` chars, runs up to `3` URL-decode passes, strips `\x00`, applies Unicode `NFKC`, collapses whitespace, and lowercases (preserving `..`). |
| [`engine/core/engine.py`](engine/core/engine.py) | `DetectionEngine` registry (`register_detector`, `unregister_detector`, `get_detector`) and fault-isolated `analyze(context)` loop incrementing per-detector `detection_count`. |
| [`engine/collectors/request_collector.py`](engine/collectors/request_collector.py) | Parses raw HTTP bytes/args via `RequestCollector` & `build_context()`, normalizes source IP, and replaces sensitive auth headers/query/form/JSON secrets with `"[REDACTED]"`. |
| [`engine/rules/signatures.py`](engine/rules/signatures.py) | Centralized compiled regex/path rule tuples (`PATH_RULES`, `SQLI_RULES`, `XSS_RULES`, `PATH_TRAVERSAL_RULES`, `COMMAND_INJECTION_RULES`, `KNOWN_SCANNERS`, `UNUSUAL_METHODS`). |
| [`engine/detectors/base.py`](engine/detectors/base.py) | Abstract `BaseDetector` contract (`name`, `category`, `enabled`, `detection_count`, `analyze()`). |
| [`engine/detectors/pattern_detector.py`](engine/detectors/pattern_detector.py) | Shared regex engine for signature detectors; extracts path + unredacted query params + body, runs `normalize()`, deduplicates matches per rule, and truncates evidence. |
| [`engine/detectors/directory_enum.py`](engine/detectors/directory_enum.py) | Stateless detector matching normalized paths against `PATH_RULES` (`exact` or `prefix`). |
| [`engine/detectors/sql_injection.py`](engine/detectors/sql_injection.py) | Subclasses `PatternDetector` with `SQLI_RULES`. |
| [`engine/detectors/xss.py`](engine/detectors/xss.py) | Subclasses `PatternDetector` with `XSS_RULES`. |
| [`engine/detectors/path_traversal.py`](engine/detectors/path_traversal.py) | Subclasses `PatternDetector` with `PATH_TRAVERSAL_RULES`. |
| [`engine/detectors/command_injection.py`](engine/detectors/command_injection.py) | Subclasses `PatternDetector` with `COMMAND_INJECTION_RULES`. |
| [`engine/detectors/suspicious_request.py`](engine/detectors/suspicious_request.py) | Stateless anomaly detector checking `UNUSUAL_METHODS`, `KNOWN_SCANNERS` `User-Agent`, missing `host` header, and URL length `> max_url_length`. |
| [`engine/detectors/brute_force.py`](engine/detectors/brute_force.py) | Stateful detector counting `POST` requests per IP to login paths (`/login`, `/wp-login.php`, etc.) over a `60s` sliding window (`>= 5` attempts). |
| [`engine/detectors/endpoint_enum.py`](engine/detectors/endpoint_enum.py) | Stateful detector counting distinct requested paths per IP over `60s` (`>= 15` distinct paths). |
| [`engine/analyzers/behavior.py`](engine/analyzers/behavior.py) | `BehaviorAnalyzer`: tracks recent `(timestamp, category)` events per IP over `600s` and scores `0.1..1.0` from request frequency + category diversity. |
| [`engine/analyzers/automation.py`](engine/analyzers/automation.py) | `AutomationAnalyzer`: scores bot likelihood `0.1..1.0` from `KNOWN_SCANNERS` UA (`0.95`), low inter-request intervals (`< 0.2s` -> `0.85`), and low timing variance (`< 0.05`). |
| [`engine/analyzers/session_analyzer.py`](engine/analyzers/session_analyzer.py) | `SessionAnalyzer`: assigns UUID session IDs keyed by IP (+ short cookie MD5 hash) with a `1800s` idle timeout. |
| [`engine/events/event.py`](engine/events/event.py) | `SecurityEvent` dataclass holding consolidated detection fields, `related_results`, and `metadata`. |
| [`engine/events/storage_interface.py`](engine/events/storage_interface.py) | Abstract `EventSink.save(event)` boundary keeping `engine/` independent of `backend/`. |
| [`engine/events/event_processor.py`](engine/events/event_processor.py) | `EventProcessor`: selects dominant result (`severity`, `confidence`), averages confidence, merges evidence/reasons/metadata, and calls `sink.save()`. |
| [`engine/network/ip_utils.py`](engine/network/ip_utils.py) | `normalize_ip()`, `is_loopback()`, `is_private()` (unwraps IPv4-mapped IPv6 addresses). |
| [`engine/network/port_scan_detector.py`](engine/network/port_scan_detector.py) | `PortScanDetector`: records `(timestamp, port)` probes per IP (`30s` window) and alerts when distinct ports reach `>= 5` during `analyze()`. |
| [`engine/network/connection_monitor.py`](engine/network/connection_monitor.py) | `ConnectionMonitor`: binds optional decoy TCP ports (`[2222, 2121, 3307, 8081]`), logs & feeds `PortScanDetector.record_connection()`, sleeps `0.1s`, and closes. |
| [`engine/server/response_simulator.py`](engine/server/response_simulator.py) | `simulate_response()`: builds static `HTTP/1.1` fake Apache `200`/`403`/`404` responses (`_HTML_LOGIN`, `_HTML_FORBIDDEN`, `_ROBOTS_TXT`, `_HTML_NOT_FOUND`). |
| [`engine/server/request_handler.py`](engine/server/request_handler.py) | `RequestHandler`: per-connection socket handler driving `collect -> analyze -> process -> simulate_response`. |
| [`engine/server/http_server.py`](engine/server/http_server.py) | `HoneypotHTTPServer`: `asyncio.start_server` wrapper managing start/stop lifecycle on `HONEYPOT_HOST:HONEYPOT_PORT`. |

#### B. Backend API, Integration & Database (`backend/` & `alembic/`)

| File | Responsibility & Purpose |
| :--- | :--- |
| [`backend/config.py`](backend/config.py) | Strict `.env` configuration loader (`Settings`) validating required keys and rejecting placeholder secrets. |
| [`backend/main.py`](backend/main.py) | FastAPI app root: registers detectors/analyzers, runs DB init & engine startup in `lifespan()`, adds middleware, and mounts all routers. |
| [`backend/passwords.py`](backend/passwords.py) | Password hashing (`hashlib.scrypt` N=16384, r=8, p=1 + 16-byte random salt) and constant-time verification. |
| [`backend/auth.py`](backend/auth.py) | Issues/validates HMAC-SHA256 `hp_session` cookies and `X-API-Key` / `?api_key=` credentials for HTTP (`require_auth`) and WebSockets (`authenticate_websocket`). |
| [`backend/middleware/rate_limit.py`](backend/middleware/rate_limit.py) | Sliding `60s` per-`IP:path` rate limiter returning HTTP `429` above `AUTH_RATE_LIMIT_PER_MINUTE` / `API_RATE_LIMIT_PER_MINUTE`. |
| [`backend/api/dependencies.py`](backend/api/dependencies.py) | Re-exports `get_db` and `require_auth` for route modules. |
| [`backend/api/routes/health.py`](backend/api/routes/health.py) | Unauthenticated `GET /api/health` liveness probe. |
| [`backend/api/routes/auth.py`](backend/api/routes/auth.py) | `POST /api/auth/signup` (single-admin lock), `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, auditing each action. |
| [`backend/api/routes/events.py`](backend/api/routes/events.py) | `GET /api/events`, `GET /api/events/export`, `GET /api/events/{event_id}` (with related IP events + annotations), and `POST /api/events/{event_id}/annotation`. |
| [`backend/api/routes/attackers.py`](backend/api/routes/attackers.py) | `GET /api/attackers`, `GET /api/attackers/{ip}`, `GET /api/attackers/{ip}/events`, and `GET /api/attackers/{ip}/timeline`. |
| [`backend/api/routes/statistics.py`](backend/api/routes/statistics.py) | Aggregated telemetry endpoints: `/api/statistics`, `/attacks`, `/severity`, `/timeline`, `/top-targets`, `/top-sources`, `/hourly`. |
| [`backend/api/routes/detectors.py`](backend/api/routes/detectors.py) | `GET /api/detectors` and `GET /api/detectors/{name}` reporting live detector states and detection counts. |
| [`backend/api/routes/system.py`](backend/api/routes/system.py) | `GET /api/system/status` and `/api/system/metrics` (DB ping `SELECT 1`, queue depth/capacity/utilization, processed/dropped/error counters, WS count, uptime). |
| [`backend/api/websockets/events.py`](backend/api/websockets/events.py) | `/ws` and `/ws/events` handler authenticating handshake (`4001` on failure), registering socket, and sending 30s `{"type": "ping"}` keepalives. |
| [`backend/integration/event_sink.py`](backend/integration/event_sink.py) | `BackendEventSink`: non-blocking `put_nowait()` into bounded `asyncio.Queue` with drop counter. |
| [`backend/integration/event_mapper.py`](backend/integration/event_mapper.py) | `to_db_dict()`: converts engine `SecurityEvent` dataclasses/enums into plain dicts. |
| [`backend/integration/engine_adapter.py`](backend/integration/engine_adapter.py) | `EngineAdapter`: owns bounded `asyncio.Queue`, background `"event-worker"` task, and runtime throughput/drop/error telemetry. |
| [`backend/services/event_service.py`](backend/services/event_service.py) | `EventService.persist_and_broadcast()`: atomic DB commit (`SecurityEventModel` + `SourceObservationModel`) followed by WebSocket broadcast. |
| [`backend/services/ws_manager.py`](backend/services/ws_manager.py) | Singleton `WebSocketManager` tracking active client sockets and pruning failed senders during `broadcast()`. |
| [`backend/database/connection.py`](backend/database/connection.py) | Async SQLAlchemy engine, `AsyncSessionLocal`, `get_db()` commit/rollback context, and `init_db()` table bootstrap. |
| [`backend/database/models.py`](backend/database/models.py) | `UTCDateTime` decorator + ORM models (`UserModel`, `SecurityEventModel`, `SourceObservationModel`, `AnalystAnnotationModel`, `AuditLogModel`). |
| [`backend/database/repository.py`](backend/database/repository.py) | `UserRepository`, `EventRepository` (create, search, filter, sort, paginate, stats, hourly timeline, related events), and `SourceRepository` (IP upsert, list, audit write). |
| [`backend/schemas/`](backend/schemas/event.py) | Pydantic response/request models (`event.py`, `attacker.py`, `statistics.py`). |
| [`alembic/`](alembic/versions/001_initial_schema.py) | Alembic migration environment (`env.py`) and initial schema migration (`001_initial_schema.py`). |

#### C. Frontend Application (`frontend/src/`) & Operational Scripts (`scripts/`)

| File | Responsibility & Purpose |
| :--- | :--- |
| [`frontend/src/App.jsx`](frontend/src/App.jsx) | Root providers (`EffectsProvider`, `ToastProvider`, `AuthProvider`), routes, `ProtectedRoute`/`PublicRoute` guards, and global `<StarfieldParallax />`, `<ToastStack />`, `<BootIntro />`. |
| [`frontend/src/config/routeConfig.js`](frontend/src/config/routeConfig.js) | Single source of truth for top-level routes (`Dashboard`, `Events`, `Attackers`, `Analytics`, `System`), route depth calculation, and breadcrumb segment builder (`buildBreadcrumbs`). |
| [`frontend/src/context/`](frontend/src/context/AuthContext.jsx) & [`hooks/`](frontend/src/hooks/useEventStream.js) | Auth session restore/login/signup/logout (`AuthContext`), in-memory `reduceEffects` (`EffectsContext`), toast queue (`ToastContext`), `useDebounce`, `useEventStream` (WS reconnect + backoff), `useToast`, `useEffects`. |
| [`frontend/src/services/api.js`](frontend/src/services/api.js) & [`websocket.js`](frontend/src/services/websocket.js) | `apiRequest()` fetch wrapper (`credentials: 'include'`, `AbortSignal` support, JSON error parsing) and `getEventsWebSocketUrl()` resolver. |
| [`frontend/src/utils/`](frontend/src/utils/viewTransition.js) | `viewTransition.js` (direction-aware `document.startViewTransition` wrapper), `formatters.js` (`truncate`, `formatRelativeTime`), `validators.js`, `storage.js`. |
| [`frontend/src/styles/tokens.css`](frontend/src/styles/tokens.css) & [`index.css`](frontend/src/index.css) | Dark space design tokens (neon accents, severity palette, 4 elevation shadows, font stacks, z-index layers, motion timings, `data-reduce-effects` overrides, stagger/view-transition keyframes). |
| [`frontend/src/components/layout/`](frontend/src/components/layout/PageLayout.jsx) | `PageLayout.jsx` (56px sticky navbar, sliding active bar, `/api/health` poll, operator menu), `BreadcrumbBar.jsx` (terminal chips + sibling dropdowns + copy), `CommandPalette.jsx` (`Cmd/Ctrl+K` quick jump/filter). |
| [`frontend/src/components/effects/`](frontend/src/components/effects/StarfieldParallax.jsx) | `StarfieldParallax.jsx` (3D Canvas 2D warp starfield + scrolling perspective horizon grid), `ThreatRadar.jsx` (3D tilted radar pinging strictly on real WS events), `BootIntro.jsx` (skippable `<1.2s` boot screen). |
| [`frontend/src/components/primitives/`](frontend/src/components/primitives/index.js) & [`ui/`](frontend/src/components/ui/Button.jsx) | Reusable UI primitives (`GlassPanel`, `TiltCard`, flippable `StatCard`, `SeverityBadge`, `Skeleton`, `EmptyState`, `ErrorState`, `AnimatedNumber`, `StatusDot`, `ToastStack`) and form/modal controls (`Button`, `Input`, `Badge`, `Modal`, `Avatar`, `Card`). |
| [`frontend/src/pages/auth/AuthPage.jsx`](frontend/src/pages/auth/AuthPage.jsx) | Sign In / Sign Up tabbed gateway wrapping `LoginForm.jsx` and `SignupForm.jsx`. |
| [`frontend/src/pages/dashboard/DashboardPage.jsx`](frontend/src/pages/dashboard/DashboardPage.jsx) | Operations overview: 4 flippable `StatCard`s, vector chips, `ThreatRadar`, engine summary, live stream table (`15` recent events), and inline `EventInspectorModal`. |
| [`frontend/src/pages/events/EventsPage.jsx`](frontend/src/pages/events/EventsPage.jsx) & [`EventInspectorModal.jsx`](frontend/src/pages/events/EventInspectorModal.jsx) | Events Explorer (`Table`/`Cards`, debounced multi-field search, severity/category/IP filters, sorting, `200`-row live prepend cap, scroll-driven animations, CSV export) + deep-linked `/events/:eventId` modal (`4` forensic tabs, 3D `Prev`/`Next`, triage form). |
| [`frontend/src/pages/attackers/`](frontend/src/pages/attackers/AttackersPage.jsx) | `AttackersPage.jsx` (observed source IP table) and `AttackerDetailPage.jsx` (`/attackers/:ip` dossier with historical events & breakdown). |
| [`frontend/src/pages/analytics/AnalyticsPage.jsx`](frontend/src/pages/analytics/AnalyticsPage.jsx) | Real 24h SVG polyline/area chart with hover tooltip, severity breakdown, top targeted endpoints, and top observed source IPs. |
| [`frontend/src/pages/system/SystemPage.jsx`](frontend/src/pages/system/SystemPage.jsx) | Live backend/DB/WS/queue KPIs + registered detector status & hit-count table. |
| [`scripts/run_all.py`](scripts/run_all.py) & [`scripts/simulate_attacks.py`](scripts/simulate_attacks.py) | Uvicorn launcher (`run_all.py`) and safe local attack simulator (`7` probe scenarios with local/private-host guard). |
| *Legacy / Unreferenced UI Files* | [`components/common/StatCard.jsx`](frontend/src/components/common/StatCard.jsx) (contains TS syntax in `.jsx`), [`components/common/Badge.jsx`](frontend/src/components/common/Badge.jsx), [`layout/Navbar.jsx`](frontend/src/components/layout/Navbar.jsx), [`layout/Sidebar.jsx`](frontend/src/components/layout/Sidebar.jsx), [`pages/documents/DocumentsPage.jsx`](frontend/src/pages/documents/DocumentsPage.jsx), [`components/vernacular/`](frontend/src/components/vernacular/VernacularOrnaments.jsx), [`components/y2k/`](frontend/src/components/y2k/Y2KOrnaments.jsx) — not imported by `App.jsx`. |

---

### 4.2 Data Flow for Each Event & Task

1. **HTTP Probe Event Flow (End-to-End)**
   - **Input:** Raw TCP bytes on `HONEYPOT_PORT` (`8080`) -> `RequestHandler.handle()`.
   - **Transform:** `RequestCollector.collect()` -> `build_context()` (normalizes IP, redacts secrets, caps body at `16_384` bytes) -> immutable `RequestContext` -> `DetectionEngine.analyze()` (`9` detectors) -> `EventProcessor.process()` (merges results + analyzer scores into `SecurityEvent`) -> `BackendEventSink.save()` pushes onto `asyncio.Queue`.
   - **Decoy Reply:** `simulate_response(ctx.path, ctx.method)` immediately sends fake HTTP bytes back to the probing client without waiting for DB persistence.
   - **Persist & Fanout:** `_worker_loop()` pops event -> `to_db_dict()` -> `EventService.persist_and_broadcast()` inserts `security_events` + upserts `source_observations` + commits -> `ws_manager.broadcast()` pushes `{"type": "security_event", "data": ...}` over `/ws/events`.
   - **Display:** Connected `DashboardPage` updates KPIs optimistically, triggers `ThreatRadar` ripple, prepends row, and schedules a `600ms` debounced sync; `EventsPage` prepends matching rows (max `200`) with a `2.5s` severity flash.

2. **Decoy Port Sweep Flow (`ENABLE_DECOY_PORTS=true`)**
   - **Input:** TCP connect to ports `2222`, `2121`, `3307`, or `8081` -> `ConnectionMonitor._handle_client()`.
   - **Transform & Store:** Calls `port_scan_detector.record_connection(source_ip, port)` into in-memory `_port_attempts[ip]` (`30s` sliding window), pauses `0.1s`, and closes socket.
   - **Alert Trigger:** When that IP subsequently hits the HTTP listener, `PortScanDetector.analyze()` inspects `_port_attempts[ip]` and emits a `HIGH` (`0.9` confidence) `port_scan` detection if `>= 5` distinct ports were probed in `30s`.

3. **Events Search, Filter, Sort & Pagination Task**
   - **User Action:** Types in search box (`250ms` debounce via `useDebounce`, instant on `Enter`), selects severity pill / category / IP chip / sort option in `EventsPage.jsx`.
   - **API Request:** `buildFilterParams()` constructs query string (`page`, `page_size=20`, `sort_by`, `sort_dir`, `severity`, `attack_category`, `source_ip`, `search`); `fetchEvents()` aborts any prior in-flight `fetch()` (`AbortController`) and sends `GET /api/events?...`.
   - **Query & Return:** `EventRepository.list_events()` applies exact `WHERE` clauses + case-insensitive `.ilike()` across `path`, `source_ip`, `detection_reasons`, `attack_category` (and underscore-normalized variant), `method`, `severity`, `target`, `event_id`, counts total, sorts (`timestamp`, `severity`, `confidence`, `source_ip`, `attack_category`, `path`), paginates, and returns decoded JSON.
   - **Display:** Updates `events` table/cards and `total` counter without list-scroll glitches.

4. **Deep-Linked Event Inspection & Analyst Triage Flow**
   - **Open:** Clicking a row navigates via `navigateWithTransition(..., '/events/<event_id>', { direction: 'forward' })` -> URL param sync opens `<dialog>` in `EventInspectorModal.jsx` and fetches `GET /api/events/{event_id}`.
   - **Backend Lookup:** `EventRepository.get_by_event_id()` loads event + `annotations` relationship, `EventRepository.related_events()` fetches up to `10` other events from the same `source_ip`, and returns derived `investigation_status` (latest annotation status or `"new"`).
   - **Annotate:** Submitting the triage form sends `POST /api/events/{event_id}/annotation` (`status` checked against `{"new", "under_review", "reviewed", "false_positive"}`), inserts `AnalystAnnotationModel`, flushes/commits, re-fetches detail JSON, updates the `Analyst Log`, and triggers a toast notification.

5. **CSV Export Task**
   - **Action:** Clicking `Export CSV` opens `${base}/api/events/export?<active filters>`.
   - **Backend Stream:** `events.py` queries up to `200` matching rows (`EventRepository.list_events(page=1, page_size=200, ...)`), writes CSV headers + rows into `io.StringIO`, and returns a `StreamingResponse` (`text/csv`, `Content-Disposition: attachment; filename=events.csv`).

6. **Observed Attackers & Dossier Flow**
   - **Overview:** `AttackersPage.jsx` fetches `GET /api/attackers` (`SourceRepository.list_sources()` ordered by `last_seen DESC`) and renders IP badges, event counts, and last seen timestamp.
   - **Drilldown:** Clicking an IP navigates to `/attackers/:ip` (`AttackerDetailPage.jsx`), which loads `GET /api/attackers/{ip}` and `GET /api/attackers/{ip}/events?page=1&page_size=50` in parallel.

7. **Analytics & System Diagnostics Flows**
   - **Analytics:** `AnalyticsPage.jsx` fetches `/api/statistics`, `/api/statistics/timeline?hours=24`, `/api/statistics/top-targets?limit=8`, and `/api/statistics/top-sources?limit=8` in parallel, plotting hourly UTC buckets into an SVG chart and proportional horizontal bars.
   - **System:** `SystemPage.jsx` fetches `/api/system/metrics` and `/api/detectors` in parallel, displaying queue utilization, uptime, active WebSocket connections, and detector hit counters.

8. **Authentication & Session Lifecycle**
   - **Bootstrap:** `AuthProvider` runs `GET /api/auth/me` on boot.
   - **Signup/Login:** Forms `POST` credentials (`credentials: 'include'`) -> `RateLimitMiddleware` checks quota -> route verifies `scrypt` DB hash (or `.env` admin fallback) -> logs `audit_log` entry -> sets signed `HttpOnly` `hp_session` cookie -> subsequent REST and `/ws/events` handshakes authenticate automatically via cookie (or `X-API-Key`).

---

### 4.3 How Data Is Displayed (Presentation Rules & Safety)

- **Plain-Text XSS Isolation & Truncation:** Attacker-controlled strings (`path`, `target`, `attack_category`, `detection_reasons`, `evidence`, `metadata`, `event_id`) are rendered strictly as React text nodes (never `dangerouslySetInnerHTML`) and bounded in UI views with [`truncate()`](frontend/src/utils/formatters.js) (e.g., `44–64` chars in tables/cards, `240` chars for wire path & detection reasons) and `overflow-wrap: anywhere` / `word-break: break-word` CSS rules.
- **Consistent Severity Visual Language ([`tokens.css`](frontend/src/styles/tokens.css), [`SeverityBadge.jsx`](frontend/src/components/primitives/SeverityBadge.jsx)):**
  - `low`: Green (`#38FF66`), no glow.
  - `medium`: Cyan (`#00EEFF`), soft cyan accent.
  - `high`: Orange (`#FF6B00`), amber/orange accent.
  - `critical`: Magenta (`#FF38B8`), magenta border + pulsing critical glow (unless `prefers-reduced-motion` or `data-reduce-effects="true"`).
- **Consistent Attribution Terminology:** All tables, breadcrumbs, tooltips, and detail views label remote addresses as **Observed Source IP** (`Observed IP`) rather than asserting verified attacker attribution.
- **Honest Telemetry & Graceful Fallbacks:** Every page explicitly renders `Skeleton` loading placeholders, `EmptyState` guidance when zero rows exist, `ErrorState` with retry button on failed requests, and honest WebSocket states (`connected`, `reconnecting` banner + fallback polling, `unauthorized`, `disconnected`). `ThreatRadar` stays idle until a real `security_event` frame arrives over `/ws/events`.
- **Responsive Presentation:** Desktop uses a full-width (max `1600px`) 12-column grid with sticky filter bars; below `700px` container width, the Events table converts rows into stacked `data-label` cards; `TiltCard` 3D hover tilt, `StarfieldParallax` 3D warp canvas, and scroll-driven `view(block)` animations all obey `prefers-reduced-motion` and the operator menu's **Reduce effects** toggle.

---

### 4.4 How Data Is Stored (Database Schema & Ephemeral State)

#### A. Persistent SQLite Tables (`data/database/honeypot.db`)

All `DateTime` columns use the custom [`UTCDateTime`](backend/database/models.py) `TypeDecorator` to normalize naive SQLite datetimes back into timezone-aware UTC (`datetime.timezone.utc`) on read.

| Table (`Model`) | Columns & Types | Indexes & Relationships | Serialization / Purpose |
| :--- | :--- | :--- | :--- |
| `security_events` (`SecurityEventModel`) | `id` (PK int), `event_id` (String(36), unique), `source_ip` (String(45)), `timestamp` (UTCDateTime), `attack_category` (String(50)), `severity` (String(20)), `confidence` (Float), `detector_names` (Text), `detection_reasons` (Text), `evidence` (Text), `target` (String(500)), `method` (String(20)), `path` (String(500)), `request_id` (String(36), nullable), `metadata_json` (Text) | Indexed on `event_id`, `source_ip`, `timestamp`, `attack_category`, `severity` + composite `ix_events_ip_timestamp (source_ip, timestamp)`; 1-to-many `annotations` | JSON arrays/objects stored as `Text` (`detector_names`, `detection_reasons`, `evidence`, `metadata_json`), decoded via `json.loads()` in `_decode_event()`. |
| `source_observations` (`SourceObservationModel`) | `id` (PK int), `source_ip` (String(45), unique), `first_seen` (UTCDateTime), `last_seen` (UTCDateTime), `total_events` (Integer), `last_category` (String(50), nullable), `category_counts` (Text), `severity_counts` (Text) | Unique index on `source_ip` | Maintains running per-IP counters and JSON breakdown maps updated atomically inside `SourceRepository.upsert()`. |
| `analyst_annotations` (`AnalystAnnotationModel`) | `id` (PK int), `event_id` (FK -> `security_events.event_id`), `analyst_id` (String(100)), `status` (String(30)), `notes` (Text, nullable), `created_at` (UTCDateTime), `updated_at` (UTCDateTime) | Indexed on `event_id`; FK to `security_events` with `cascade="all, delete-orphan"` | Append-only triage trail; latest annotation status determines `investigation_status`. |
| `users` (`UserModel`) | `id` (PK int), `username` (String(100), unique), `email` (String(100), unique), `password_hash` (String(255)), `role` (String(30)), `created_at` (UTCDateTime) | Unique indexes on `username`, `email` | Stores initial administrator account (`scrypt` salted hash; signup disabled when `count >= 1`). |
| `audit_log` (`AuditLogModel`) | `id` (PK int), `timestamp` (UTCDateTime), `actor` (String(100)), `action` (String(100)), `detail` (Text, nullable), `source_ip` (String(45), nullable) | Indexed on `timestamp` | Records authentication audit events (`signup_success`, `login_success`, `login_failed`, `logout`). |

#### B. Ephemeral In-Memory State (Non-Persisted / Reset on Restart)

| Component | Stored In Memory | Bounds / Lifecycle |
| :--- | :--- | :--- |
| `EngineAdapter._queue` | Queued `SecurityEvent` objects awaiting DB write | Bounded by `EVENT_QUEUE_SIZE` (default `1000`); overflow drops increment `_dropped[0]` |
| Stateful Detectors (`brute_force`, `endpoint_enum`, `port_scan`) | Per-IP sliding timestamp/path/port `deque`s | Sliding windows (`30s`–`60s`), capped at `max_tracked_sources = 10_000` IPs |
| Stateful Analyzers (`behavior`, `automation`, `session`) | Recent category history, request timing `deque(maxlen=50)`, and active session IDs | `600s` behavior window / `1800s` session gap; cleared on restart |
| `RateLimitMiddleware._hits` | Per-`host:path` request timestamps | Sliding `60.0s` window pruned on each hit |
| `ws_manager._connections` | Active FastAPI `WebSocket` objects | Added on connect, discarded on disconnect or failed send |
| Frontend Runtime State | `EventsPage` live prepends (`max 200` rows), `ToastContext` queue (`max 4`), `EffectsContext` (`reduceEffects`), `BootIntro` (`hasPlayedBootIntro`) | Purely in-memory (`sessionStorage`/`localStorage` not used for visual flags) |

---

### Section 4 Update Template (Copy-Paste for Future Modules)

```markdown
| [`path/to/new_file`](path/to/new_file) | <Single-sentence responsibility and where it plugs into the pipeline.> |
```

And for new task flows:

```markdown
X. **<Feature / Flow Name>**
   - **Input:** <Trigger / route / socket / UI action>
   - **Transform & Store:** <Backend handler / repository / DB table or in-memory structure>
   - **Display:** <Frontend component, plain-text/truncation handling, and live update behavior>
```
