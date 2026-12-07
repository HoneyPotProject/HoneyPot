"""Centralized signature rules for all detectors.

All compiled regexes and path lists live here, grouped by category.
Detectors import from here. Tune rules here, never in detector logic.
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


@dataclass(frozen=True)
class PatternRule:
    name: str
    pattern: re.Pattern[str]
    severity: Severity
    confidence: float
    description: str


# ─── 1. DIRECTORY ENUMERATION ──────────────────────────────────────────

PATH_RULES: tuple[PathRule, ...] = (
    PathRule("/.env", "exact", Severity.HIGH, 0.9, "environment file"),
    PathRule("/.env.local", "exact", Severity.HIGH, 0.9, "local environment file"),
    PathRule("/.env.production", "exact", Severity.HIGH, 0.9, "prod environment file"),
    PathRule("/.git", "prefix", Severity.HIGH, 0.9, "git repository data"),
    PathRule("/.ssh", "prefix", Severity.HIGH, 0.9, "SSH directory"),
    PathRule("/.aws", "prefix", Severity.HIGH, 0.9, "AWS credentials"),
    PathRule("/.docker", "prefix", Severity.HIGH, 0.9, "docker configuration"),
    PathRule("/backup.zip", "exact", Severity.MEDIUM, 0.8, "backup archive"),
    PathRule("/backup.tar.gz", "exact", Severity.MEDIUM, 0.8, "backup tarball"),
    PathRule("/dump.sql", "exact", Severity.MEDIUM, 0.8, "database dump"),
    PathRule("/db.sql", "exact", Severity.MEDIUM, 0.8, "database dump"),
    PathRule("/phpmyadmin", "prefix", Severity.MEDIUM, 0.6, "database admin panel"),
    PathRule("/pma", "prefix", Severity.MEDIUM, 0.6, "phpMyAdmin shortcut"),
    PathRule("/adminer", "prefix", Severity.MEDIUM, 0.6, "Adminer database tool"),
    PathRule("/admin", "prefix", Severity.LOW, 0.5, "admin page"),
    PathRule("/administrator", "prefix", Severity.LOW, 0.5, "administrator portal"),
    PathRule("/wp-admin", "prefix", Severity.LOW, 0.5, "WordPress admin"),
    PathRule("/wp-login.php", "exact", Severity.LOW, 0.5, "WordPress login"),
    PathRule("/wp-config.php", "exact", Severity.HIGH, 0.9, "WordPress configuration"),
    PathRule("/cpanel", "prefix", Severity.LOW, 0.5, "cPanel login"),
    PathRule("/actuator", "prefix", Severity.LOW, 0.5, "Spring Actuator endpoint"),
    PathRule("/swagger-ui", "prefix", Severity.LOW, 0.5, "Swagger UI docs"),
    PathRule("/api-docs", "prefix", Severity.LOW, 0.5, "API documentation"),
)


# ─── 2. SQL INJECTION ─────────────────────────────────────────────────

SQLI_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="union_select",
        pattern=re.compile(
            r"\bunion\b(?:\s|/\*[^*]{0,50}\*/){1,10}(?:all\s{1,5}|distinct\s{1,5})?select\b",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.85,
        description="UNION SELECT injection",
    ),
    PatternRule(
        name="boolean_tautology",
        pattern=re.compile(
            r"\b(?:or|and)\s{1,3}(['\x22]?)(\w{1,20})\1\s{0,3}=\s{0,3}\1\2\1?",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.75,
        description="Boolean tautology (e.g. OR 1=1)",
    ),
    PatternRule(
        name="quote_comment",
        pattern=re.compile(r"['\x22]\s{0,3}(?:--|/\*|#)", re.IGNORECASE),
        severity=Severity.HIGH,
        confidence=0.6,
        description="Quote followed by SQL comment marker",
    ),
    PatternRule(
        name="stacked_query",
        pattern=re.compile(
            r";\s{0,3}(?:drop\s{1,3}(?:table|database)|insert\s{1,3}into"
            r"|delete\s{1,3}from|update\s{1,3}\w{1,64}\s{1,3}set"
            r"|alter\s{1,3}table|truncate\s{1,3}table|exec(?:ute)?\s)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.8,
        description="Stacked SQL query execution",
    ),
    PatternRule(
        name="time_delay",
        pattern=re.compile(
            r"\b(?:sleep\s{0,3}\(\s{0,3}\d"
            r"|benchmark\s{0,3}\(\s{0,3}\d{3,}\s{0,3},"
            r"|waitfor\s{1,3}delay\b"
            r"|pg_sleep\s{0,3}\()",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.8,
        description="Time-delay SQL function",
    ),
    PatternRule(
        name="file_access",
        pattern=re.compile(
            r"\bload_file\s{0,3}\(|\binto\s{1,3}(?:out|dump)file\b",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.8,
        description="SQL file access directive",
    ),
)


# ─── 3. CROSS-SITE SCRIPTING (XSS) ────────────────────────────────────

XSS_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="script_tag",
        pattern=re.compile(r"<\s{0,3}script\b", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.8,
        description="Script tag injection",
    ),
    PatternRule(
        name="event_handler",
        pattern=re.compile(r"<[a-z][^>]{0,200}?[\s/\x22']on\w{1,20}\s{0,3}=", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.8,
        description="HTML tag event handler injection",
    ),
    PatternRule(
        name="javascript_scheme",
        pattern=re.compile(r"\bjavascript\s{0,3}:", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.5,
        description="javascript: URI scheme",
    ),
    PatternRule(
        name="vbscript_scheme",
        pattern=re.compile(r"\bvbscript\s{0,3}:", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.5,
        description="vbscript: URI scheme",
    ),
    PatternRule(
        name="dangerous_tag",
        pattern=re.compile(r"<\s{0,3}(?:iframe|object|embed|svg)\b", re.IGNORECASE),
        severity=Severity.MEDIUM,
        confidence=0.6,
        description="Embedded content HTML tag",
    ),
)


# ─── 4. PATH TRAVERSAL ────────────────────────────────────────────────

PATH_TRAVERSAL_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="dot_dot_slash",
        pattern=re.compile(r"(?:\.\./|\.\.\\)", re.IGNORECASE),
        severity=Severity.HIGH,
        confidence=0.85,
        description="Relative directory traversal (../ or ..\\)",
    ),
    PatternRule(
        name="system_files",
        pattern=re.compile(
            r"(?:/etc/(?:passwd|shadow|hosts|issue|group)"
            r"|/windows/(?:system32|win\.ini|boot\.ini)"
            r"|/proc/(?:self|version|cmdline))",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.9,
        description="Attempt to access sensitive operating system files",
    ),
)


# ─── 5. COMMAND INJECTION ─────────────────────────────────────────────

# Shell operators + command words (both required or piped/chained)
_CMD_OPERATORS = r"(?:;|&&|\|\||`|\$\(|(?:^|[\s\w\x22')\]+=])\|(?!\|))"
_CMD_WORDS = (
    r"\b(?:cat|ls|pwd|whoami|id|uname|wget|curl|nc|netcat|ncat|socat|"
    r"bash|sh|dash|zsh|ash|ksh|csh|python|python2|python3|perl|ruby|php|"
    r"nslookup|dig|ping|chmod|chown|kill|rm|printenv|mkfifo|base64|"
    r"ifconfig|netstat|telnet|ssh|scp|awk|sed|xargs|grep|head|tail)\b"
)
_SUBSHELL_WORDS = (
    r"\b(?:cat|ls|pwd|whoami|id|uname|wget|curl|nc|netcat|ncat|socat|"
    r"bash|sh|dash|zsh|python|python2|python3|perl|ruby|php|nslookup|dig|ping|"
    r"chmod|chown|kill|rm|env|printenv|echo|printf|base64|awk|sed|grep|find|"
    r"head|tail|ps|ifconfig|netstat|ss|arp|cmd(?:\.exe)?|powershell(?:\.exe)?|pwsh(?:\.exe)?)\b"
)
_BIN_PREFIX = r"(?:/(?:usr/(?:local/)?)?s?bin/)"

COMMAND_INJECTION_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        name="reverse_shell",
        pattern=re.compile(
            r"(?:/dev/(?:tcp|udp)/[^\s/]{1,64}/\d{1,5}"
            r"|\b(?:bash|sh|dash|zsh)\s{1,3}-i\b"
            r"|\bnc(?:at)?\s{1,3}[^\n]{0,60}?-[ec]\b"
            r"|\bmkfifo\s{1,3}[^\s;]{1,80}"
            r"|\bsocat\s{1,3}[^\n]{0,60}?(?:exec|tcp):)",
            re.IGNORECASE,
        ),
        severity=Severity.CRITICAL,
        confidence=0.95,
        description="Reverse shell or interactive shell payload",
    ),
    PatternRule(
        name="shellshock",
        pattern=re.compile(r"\(\s*\)\s{0,3}\{\s{0,3}:\s{0,3};\s{0,3}\}\s{0,3};", re.IGNORECASE),
        severity=Severity.CRITICAL,
        confidence=0.95,
        description="Shellshock Bash function injection",
    ),
    PatternRule(
        name="subshell_execution",
        pattern=re.compile(
            rf"(?:\$\(|\x60)\s{{0,3}}(?:{_BIN_PREFIX})?{_SUBSHELL_WORDS}",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.9,
        description="Command substitution subshell execution",
    ),
    PatternRule(
        name="ifs_bypass",
        pattern=re.compile(
            rf"(?:\$\{{?ifs\}}?(?:[^\n]{{0,40}}?{_CMD_WORDS}|/(?:etc|bin|usr|tmp|var)/)"
            rf"|{_CMD_WORDS}\$\{{?ifs\}}?)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.9,
        description="Shell IFS separator bypass attempt",
    ),
    PatternRule(
        name="newline_command_injection",
        pattern=re.compile(
            rf"\n\s{{0,3}}(?:{_BIN_PREFIX})?{_CMD_WORDS}(?!\s*=)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.85,
        description="Newline-delimited OS command injection",
    ),
    PatternRule(
        name="binary_path_execution",
        pattern=re.compile(
            r"(?:;|&&|\|\||\||[\n`]|\$\()\s{0,3}/(?:usr/(?:local/)?)?s?bin/"
            r"(?:sh|bash|dash|zsh|ash|ksh|csh|cat|nc|netcat|ncat|curl|wget|"
            r"python[23]?|perl|ruby|php|id|whoami|uname)\b"
            r"|/bin/(?:ba)?sh\s{1,3}-[ic]\b",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.88,
        description="Direct Unix binary path execution attempt",
    ),
    PatternRule(
        name="windows_command_injection",
        pattern=re.compile(
            r"(?:;|&&|\|\||\||&\s{0,3}|\n|`|\$\()\s{0,3}"
            r"(?:cmd(?:\.exe)?\s{1,3}/[ck]\b"
            r"|cmd\.exe\b"
            r"|powershell(?:\.exe)?\b"
            r"|pwsh(?:\.exe)?\b"
            r"|certutil(?:\.exe)?\b"
            r"|bitsadmin(?:\.exe)?\b"
            r"|mshta(?:\.exe)?\b"
            r"|regsvr32(?:\.exe)?\b"
            r"|rundll32(?:\.exe)?\b"
            r"|systeminfo(?:\.exe)?\b"
            r"|tasklist(?:\.exe)?\b"
            r"|ipconfig(?:\.exe)?\b"
            r"|net(?:\.exe)?\s{1,3}(?:user|localgroup|share)\b)",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.88,
        description="Windows shell or living-off-the-land binary injection",
    ),
    PatternRule(
        name="operator_and_command",
        pattern=re.compile(rf"{_CMD_OPERATORS}\s{{0,3}}{_CMD_WORDS}(?!\s*=)", re.IGNORECASE),
        severity=Severity.HIGH,
        confidence=0.85,
        description="Shell command separator followed by system utility",
    ),
    PatternRule(
        name="command_and_operator",
        pattern=re.compile(
            rf"{_CMD_WORDS}(?!\s*=)\s{{0,3}}(?:;|&&|\|\||\|(?!\|)|`|\$\()",
            re.IGNORECASE,
        ),
        severity=Severity.HIGH,
        confidence=0.75,
        description="System utility chained with shell operator",
    ),
)


# ─── 6. SUSPICIOUS REQUESTS ───────────────────────────────────────────

KNOWN_SCANNERS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\b(?:sqlmap|nikto|nmap|dirbuster|gobuster|masscan|zgrab|wpscan|hydra)\b", re.IGNORECASE),
    re.compile(r"\b(?:burpcollaborator|acunetix|nessus|openvas|nuclei)\b", re.IGNORECASE),
)

UNUSUAL_METHODS: frozenset[str] = frozenset(
    {"TRACE", "CONNECT", "TRACK", "DEBUG", "PROPFIND", "PROPPATCH", "MKCOL", "COPY", "MOVE", "LOCK", "UNLOCK"}
)
