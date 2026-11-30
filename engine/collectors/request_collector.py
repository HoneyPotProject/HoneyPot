"""Builds an immutable RequestContext from parsed HTTP data and redacts secrets."""

from __future__ import annotations

import re
import uuid
from collections.abc import Mapping
from datetime import UTC, datetime
from email import message_from_bytes
from typing import Any
from urllib.parse import parse_qsl

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.network.ip_utils import normalize_ip

REDACTED = "[REDACTED]"

_SENSITIVE_HEADERS = frozenset(
    {"authorization", "proxy-authorization", "cookie", "set-cookie", "x-api-key"}
)
_KEYS = r"password|passwd|pwd|secret|token|api[_-]?key|credit_card|ssn"
_SENSITIVE_KEY = re.compile(_KEYS, re.IGNORECASE)
# form body:  a=1&password=hunter2   -> keeps "password=" and replaces the value
_FORM_SECRET = re.compile(rf"((?:^|&)[^&=]*(?:{_KEYS})[^&=]*=)[^&]*", re.IGNORECASE)
# json body:  {"password": "hunter2"} -> keeps the key and replaces the string value
_JSON_SECRET = re.compile(rf'("[^"]*(?:{_KEYS})[^"]*"\s*:\s*)"(?:[^"\\]|\\.)*"', re.IGNORECASE)


def _redact_body(body: str) -> str:
    body = _FORM_SECRET.sub(rf"\1{REDACTED}", body)
    return _JSON_SECRET.sub(rf'\1"{REDACTED}"', body)


def build_context(
    *,
    source_ip: str,
    method: str,
    target: str,
    headers: Mapping[str, str],
    body: bytes,
    config: EngineConfig | None = None,
    timestamp: datetime | None = None,
    request_id: str | None = None,
) -> RequestContext:
    config = config or EngineConfig()

    ip = normalize_ip(source_ip)  # raises ValueError on garbage

    # Split: "path?query#fragment". Path stays raw and undecoded.
    target_clean = target.partition("#")[0]
    path, _, query = target_clean.partition("?")

    query_params = {
        key: REDACTED if _SENSITIVE_KEY.search(key) else value
        for key, value in parse_qsl(query, keep_blank_values=True)
    }

    clean_headers: dict[str, str] = {}
    for name, value in list(headers.items())[: config.max_header_count]:
        name_lower = name.lower()
        clean_headers[name_lower] = REDACTED if name_lower in _SENSITIVE_HEADERS else value

    text = body[: config.max_body_bytes].decode("utf-8", errors="replace")

    return RequestContext(
        source_ip=ip,
        method=method.upper(),
        path=path or "/",
        query_params=query_params,
        headers=clean_headers,
        body=_redact_body(text),
        timestamp=timestamp or datetime.now(UTC),
        request_id=request_id or str(uuid.uuid4()),
    )


class RequestCollector:
    """Collects raw HTTP request data into an immutable RequestContext."""

    def __init__(self, config: EngineConfig | None = None) -> None:
        self.config = config or EngineConfig()

    def collect(self, *args: Any, **kwargs: Any) -> RequestContext:
        """Parse raw request bytes or explicit arguments into a RequestContext."""
        # Pattern 1: collect(raw_bytes_or_str, source_ip="127.0.0.1", source_port=8080)
        if args and (isinstance(args[0], (bytes, bytearray)) or "\n" in str(args[0])):
            raw = args[0]
            if isinstance(raw, str):
                raw = raw.encode("utf-8", errors="replace")
            source_ip = args[1] if len(args) > 1 else kwargs.get("source_ip", "127.0.0.1")

            # Split request line and headers from body
            parts = re.split(b"\r?\n\r?\n", raw, maxsplit=1)
            header_part = parts[0]
            body_part = parts[1] if len(parts) > 1 else b""

            lines = header_part.split(b"\r\n")
            if len(lines) == 1:
                lines = header_part.split(b"\n")

            request_line = lines[0].decode("latin-1", errors="replace")
            rl_parts = request_line.strip().split()
            method = rl_parts[0] if rl_parts else "GET"
            target = rl_parts[1] if len(rl_parts) > 1 else "/"

            headers: dict[str, str] = {}
            for line in lines[1:]:
                line_str = line.decode("latin-1", errors="replace").strip()
                if not line_str:
                    continue
                k, _, v = line_str.partition(":")
                headers[k.strip()] = v.strip()

            return build_context(
                source_ip=source_ip,
                method=method,
                target=target,
                headers=headers,
                body=body_part,
                config=self.config,
            )

        # Pattern 2: collect(source_ip, method, raw_url, headers, body="")
        if len(args) >= 3 or "source_ip" in kwargs:
            source_ip = args[0] if len(args) > 0 else kwargs["source_ip"]
            method = args[1] if len(args) > 1 else kwargs.get("method", "GET")
            target = args[2] if len(args) > 2 else kwargs.get("raw_url", kwargs.get("target", "/"))
            headers = args[3] if len(args) > 3 else kwargs.get("headers", {})
            body = args[4] if len(args) > 4 else kwargs.get("body", b"")
            if isinstance(body, str):
                body = body.encode("utf-8", errors="replace")

            return build_context(
                source_ip=source_ip,
                method=method,
                target=target,
                headers=headers,
                body=body,
                config=self.config,
            )

        raise ValueError("Invalid arguments passed to RequestCollector.collect()")
