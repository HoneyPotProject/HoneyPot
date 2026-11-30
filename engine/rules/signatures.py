"""Centralized signature rules for all detectors.

Tune rules here, never in detector logic.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from engine.core.detection import Severity


@dataclass(frozen=True)
class PathRule:
    pattern: str  # lowercase, starts with "/"
    match: Literal["exact", "prefix"]
    severity: Severity
    confidence: float
    description: str


PATH_RULES: tuple[PathRule, ...] = (
    PathRule("/.env", "exact", Severity.HIGH, 0.9, "environment file"),
    PathRule("/.git", "prefix", Severity.HIGH, 0.9, "git repository data"),
    PathRule("/backup.zip", "exact", Severity.MEDIUM, 0.8, "backup archive"),
    PathRule("/phpmyadmin", "prefix", Severity.MEDIUM, 0.6, "database admin panel"),
    PathRule("/admin", "prefix", Severity.LOW, 0.5, "admin page"),
    PathRule("/wp-admin", "prefix", Severity.LOW, 0.5, "WordPress admin"),
    PathRule("/wp-login.php", "exact", Severity.LOW, 0.5, "WordPress login"),
)

SQL_INJECTION_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"union\s+(all\s+)?select"),
    re.compile(r"or\s+['\"]?\d+['\"]?\s*=\s*['\"]?\d+"),
    re.compile(r";\s*(drop|delete|insert|update|alter)\s+"),
    re.compile(r"'\s*or\s+'"),
    re.compile(r"sleep\s*\(\s*\d+\s*\)"),
    re.compile(r"benchmark\s*\("),
    re.compile(r"waitfor\s+delay"),
    re.compile(r"load_file\s*\("),
    re.compile(r"into\s+(out|dump)file"),
    re.compile(r"(information_schema|extractvalue\s*\(|updatexml\s*\()"),
)

XSS_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"<script[\s>/]"),
    re.compile(r"</script>"),
    re.compile(r"javascript\s*:"),
    re.compile(r"on(error|load|click|mouseover|focus|blur|submit|change)\s*="),
    re.compile(r"<iframe[\s>/]"),
    re.compile(r"<object[\s>/]"),
    re.compile(r"<embed[\s>/]"),
    re.compile(r"<svg[^>]*\son\w+\s*="),
    re.compile(r"expression\s*\("),
    re.compile(r"vbscript\s*:"),
)

PATH_TRAVERSAL_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\.\./"),
    re.compile(r"\.\.\\"),
    re.compile(r"%2e%2e"),
    re.compile(r"\.\.%2f"),
    re.compile(r"\.\.%5c"),
    re.compile(r"(etc/passwd|etc/shadow|windows/system32|win\.ini|boot\.ini)"),
)

COMMAND_SEPARATORS: tuple[str, ...] = (";", "&&", "||", "|", "`", "$(")
COMMAND_WORDS: re.Pattern[str] = re.compile(
    r"\b(cat|ls|pwd|whoami|id|uname|wget|curl|nc|ncat|bash|sh|python|perl|ruby|php|"
    r"nslookup|ping|chmod|chown|rm|kill|iptables)\b"
)

SCANNER_USER_AGENTS: tuple[str, ...] = (
    "sqlmap",
    "nikto",
    "nmap",
    "dirbuster",
    "gobuster",
    "wfuzz",
    "ffuf",
    "masscan",
    "zgrab",
    "nuclei",
    "openvas",
    "acunetix",
    "nessus",
    "burpsuite",
    "dirb",
    "w3af",
)

UNUSUAL_METHODS: frozenset[str] = frozenset({
    "TRACE",
    "CONNECT",
    "PROPFIND",
    "MKCOL",
    "MOVE",
    "COPY",
    "LOCK",
    "UNLOCK",
    "TRACK",
})

LOGIN_PATHS: frozenset[str] = frozenset({
    "/login",
    "/signin",
    "/wp-login.php",
    "/admin/login",
    "/user/login",
    "/account/login",
})
