# Security & Isolation Design

## Non-Negotiable Rules
- Never execute attacker input, uploaded scripts, or SQL (`eval`, `exec`, `subprocess`, `os.system`).
- Never build real host file paths or outbound network requests from request data.
- Never store passwords, session secrets, tokens, or sensitive headers in logs or SQLite; redact in `request_collector.py` before any event is created.
- Never render attacker-controlled strings as raw HTML in the dashboard.

## Isolation Layers
1. **Two-process split:** `scripts/run_honeypot.py` (decoy listener) and `backend/main.py` (loopback-only `127.0.0.1:8000` management API) share only SQLite in WAL mode.
2. **Dedicated unprivileged user:** Run both services under a dedicated `honeypot` user with no `sudo`, database file mode `600`, and `data/` mode `700`.
3. **systemd sandboxing:** See [honeypot.service](file:///C:/honeypot/HoneyPot/deploy/honeypot.service) and [honeypot-api.service](file:///C:/honeypot/HoneyPot/deploy/honeypot-api.service) (`NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome`, `PrivateTmp`, `ReadWritePaths` limited to `data/`, `MemoryMax`, `CPUQuota`, `TasksMax`, `RestrictAddressFamilies`).
4. **Firewall (`nftables`):** See [nftables.conf](file:///C:/honeypot/HoneyPot/deploy/nftables.conf) — default-deny inbound/outbound, decoy ports only, API on loopback only.
5. **Application limits:** Bounded URL, header, and body sizes (`EngineConfig`), bounded sliding windows (`SlidingWindowStore`), read timeouts, and connection semaphores (`HoneypotHTTPServer`).

## Pre-Exposure Checklist
- [ ] All unit, engine, and security tests pass (`pytest`).
- [ ] Runs in an isolated VM as an unprivileged user with systemd + nftables active.
- [ ] Outbound traffic blocked and management API verified unreachable from outside loopback.
- [ ] No real credentials or personal data on the host; retention pruning scheduled (`scripts/prune_old_events.py`).
