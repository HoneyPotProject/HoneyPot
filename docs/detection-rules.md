# Detection Rules & Limits

All signature patterns and metadata constants live in `engine/rules/signatures.py`. Thresholds and size limits live in `engine/core/config.py` (`EngineConfig`).

---

## Path Traversal (`PathTraversalDetector`)

- **Rules (`PATH_TRAVERSAL_RULES`):**
  - `dot_dot_segment`: Matches `../` and `..\` as whole path segments (`HIGH`, `0.85`).
  - `filter_bypass_traversal`: Matches multi-dot filter-bypass forms like `....//` (`HIGH`, `0.85`).
  - `sensitive_target_file`: Matches common OS file targets such as `/etc/passwd`, `/etc/shadow`, `/proc/self/environ`, `windows/win.ini`, `boot.ini` (`HIGH`, `0.90`).
- **Inputs inspected:** Normalized `path`, query parameter names and values, headers, and body via `engine/core/inspection.py`.
- **False positives:** Filenames containing `..` without segment separators (e.g., `report..final.pdf`, `1..10`, `v1..2`) are ignored.
- **Limits:** Bounded URL-decoding (`max_rounds=3`) and input truncation (`8,192` chars) in `normalizer.py`; never resolves paths on disk.

---

## Command Injection (`CommandInjectionDetector`)

- **Rules (`COMMAND_INJECTION_RULES`):**
  - `chained_shell_command`: Requires a shell operator (`;`, `&&`, `||`, `|`, `` ` ``, `$(`) followed by a bounded command word on a word boundary (`HIGH`, `0.85`).
  - `shell_binary_path`: Explicit shell/interpreter paths like `/bin/sh`, `/bin/bash`, `/usr/bin/python3` (`HIGH`, `0.85`).
  - `reverse_shell_idiom`: Reverse-shell idioms (`bash -i`, `nc -e`, `/dev/tcp/`, `mkfifo `) (`HIGH`, `0.90`).
  - `shellshock_idiom`: `() { :;}` pattern (`HIGH`, `0.90`).
  - `ifs_evasion`: `$IFS` / `${IFS}` whitespace evasion (`HIGH`, `0.85`).
- **False positives:** Prose containing `;` or `&&` without command words (e.g., `P@ss;word`, `Tom && Jerry`), `id=3`, `catalog`, and `"select a laptop"` are not flagged.
- **Limits:** Confidence capped at `0.90`. Input is never passed to `os.system`, `subprocess`, `eval`, or `exec`.

---

## Suspicious Request (`SuspiciousRequestDetector`)

- **Signals:**
  - Strong signals: unusual HTTP method (not in `ALLOWED_HTTP_METHODS`), oversized URL or headers (`EngineConfig`), control characters in path/headers, conflicting `Content-Length` + `Transfer-Encoding` headers, and optional `parse_errors` attached to `RequestContext`.
  - Weak signals: missing `Host` header, scanner-style `User-Agent` (`SCANNER_USER_AGENT_TOKENS`).
- **Scoring:** Always `Severity.LOW`, confidence capped at `0.60`. Silent when only a single weak signal fires.
- **False positives & limits:** Custom clients or health checks may omit headers or use non-standard User-Agents; metadata alone never produces high-severity alerts.

---

## SQL Injection (`SqlInjectionDetector`)

- **Rules (`SQLI_RULES`):** `union_select`, `boolean_tautology`, `quote_comment`, `stacked_query`, `time_delay`, `file_access` (`Severity.HIGH`, confidence `0.60–0.85`).
- **Wording:** Always reports `"matched a SQL injection pattern"` (never `"succeeded"`).

## Cross-Site Scripting (`XSSDetector`)

- **Rules (`XSS_RULES`):** `script_tag`, `event_handler`, `javascript_scheme`, `vbscript_scheme`, `dangerous_tag` (`Severity.MEDIUM`, confidence `0.50–0.80`), with one-pass `html.unescape` support.

---

## Known Limits (All Signature Detectors)

- Regex signatures cannot tell whether an attack would work, and new obfuscation can evade them.
- Text that discusses SQL or HTML (e.g., rich-text fields or technical blog comments) can match; confidence stays moderate for that reason.
- Redacted password fields and repeated query keys (where only one value is kept) are not inspected.
- The normalizer has a decode-round limit (`max_rounds=3`), so exotic multi-round encodings can slip through.
