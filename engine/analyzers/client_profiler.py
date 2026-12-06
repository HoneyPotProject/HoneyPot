"""Extracts non-secret client, obfuscation, and tool-fingerprint hints from requests."""

from __future__ import annotations

import hashlib
import json
import re
from urllib.parse import parse_qsl

from engine.core.context import RequestContext
from engine.rules.signatures import SCANNER_USER_AGENT_TOKENS

_CLI_CLIENT_TOKENS: tuple[str, ...] = (
    "curl",
    "wget",
    "python-requests",
    "python-urllib",
    "httpx",
    "aiohttp",
    "go-http-client",
    "libwww-perl",
    "scrapy",
    "java/",
    "ruby",
    "httpie",
)

_USERNAME_KEYS = frozenset({"username", "user", "log", "login", "email", "account"})

_DOUBLE_URL_RE = re.compile(r"%25[0-9a-fA-F]{2}")
_URL_ENC_RE = re.compile(r"%[0-9a-fA-F]{2}")
_HTML_ENTITY_RE = re.compile(r"&(?:lt|gt|quot|apos|amp|#\d{1,5}|#x[0-9a-fA-F]{1,4});", re.I)
_NULL_BYTE_RE = re.compile(r"%00|\x00")
_SQL_COMMENT_RE = re.compile(r"/\*[\s\S]{0,40}\*/")
_IFS_RE = re.compile(r"\$\{?ifs\}?", re.I)
_MIXED_CASE_TOKEN_RE = re.compile(r"\b(?:union|select|script|onerror|onload|sleep|waitfor)\b", re.I)


def detect_obfuscation(raw_target: str, body_text: str, headers: dict[str, str]) -> list[str]:
    """Identify encoding and evasion techniques visible in raw/redacted request parts."""
    combined = f"{raw_target}\n{body_text}\n{headers.get('user-agent', '')}\n{headers.get('referer', '')}"
    techniques: list[str] = []

    if _DOUBLE_URL_RE.search(combined):
        techniques.append("double_url_encoding")
    elif _URL_ENC_RE.search(combined):
        techniques.append("url_encoding")
    if _HTML_ENTITY_RE.search(combined):
        techniques.append("html_entities")
    if _NULL_BYTE_RE.search(combined):
        techniques.append("null_byte_injection")
    if _SQL_COMMENT_RE.search(combined):
        techniques.append("sql_comment_obfuscation")
    if _IFS_RE.search(combined):
        techniques.append("ifs_whitespace_evasion")
    if "+" in raw_target or "+" in body_text:
        techniques.append("plus_space_encoding")

    for match in _MIXED_CASE_TOKEN_RE.finditer(combined):
        word = match.group(0)
        if not (word.islower() or word.isupper() or word.istitle()):
            techniques.append("mixed_case_evasion")
            break

    return techniques


def extract_attempted_username(context: RequestContext) -> str:
    """Safely extract an attempted username (never passwords) from login/query inputs."""
    for key, val in context.query_params.items():
        if key.strip().lower() in _USERNAME_KEYS and val and val != "[REDACTED]":
            return val[:80]

    body = (context.body or "").strip()
    if not body:
        return ""

    if body.startswith("{"):
        try:
            parsed = json.loads(body)
            if isinstance(parsed, dict):
                for key, val in parsed.items():
                    if str(key).strip().lower() in _USERNAME_KEYS and isinstance(val, str):
                        if val and val != "[REDACTED]":
                            return val[:80]
        except Exception:
            pass

    for key, val in parse_qsl(body, keep_blank_values=False):
        if key.strip().lower() in _USERNAME_KEYS and val and val != "[REDACTED]":
            return val[:80]

    return ""


def profile_client(
    context: RequestContext,
    *,
    raw_target: str,
    automation_score: float,
) -> dict:
    """Build client classification, header anomalies, proxy hints, and obfuscation metadata."""
    ua = context.headers.get("user-agent", "")
    ua_lower = ua.lower()

    scanner_match = next((t for t in SCANNER_USER_AGENT_TOKENS if t in ua_lower), None)
    cli_match = next((t for t in _CLI_CLIENT_TOKENS if t in ua_lower), None)

    if scanner_match:
        client_class = "Scanner / Exploit Tool"
        tool_hint = scanner_match
    elif cli_match:
        client_class = "CLI / Script Client"
        tool_hint = cli_match
    elif not ua:
        client_class = "Missing User-Agent (Minimal)"
        tool_hint = "headless"
    elif automation_score >= 0.6:
        client_class = "Automated Pattern Client"
        tool_hint = ua[:40]
    elif "mozilla/" in ua_lower or "chrome/" in ua_lower or "safari/" in ua_lower:
        client_class = "Browser-like Header"
        tool_hint = "browser-ua"
    else:
        client_class = "Custom HTTP Client"
        tool_hint = ua[:40]

    anomalies: list[str] = []
    if "host" not in context.headers:
        anomalies.append("missing_host")
    if not ua:
        anomalies.append("missing_user_agent")
    if "accept" not in context.headers:
        anomalies.append("missing_accept")
    if len(context.headers) <= 2:
        anomalies.append("minimal_headers")

    forwarded_for = (
        context.headers.get("x-forwarded-for")
        or context.headers.get("x-real-ip")
        or context.headers.get("forwarded")
        or ""
    )[:120]
    if forwarded_for or "via" in context.headers:
        anomalies.append("proxy_headers_present")

    fingerprint_material = f"{context.method}|{raw_target}|{context.body}".encode(
        "utf-8", errors="replace"
    )
    payload_sha256 = hashlib.sha256(fingerprint_material).hexdigest()[:16]

    return {
        "client_class": client_class,
        "client_tool_hint": tool_hint,
        "header_order": list(context.headers.keys())[:16],
        "header_anomalies": anomalies,
        "forwarded_for": forwarded_for,
        "attempted_username": extract_attempted_username(context),
        "obfuscation_techniques": detect_obfuscation(
            raw_target, context.body, dict(context.headers)
        ),
        "payload_sha256": payload_sha256,
    }
