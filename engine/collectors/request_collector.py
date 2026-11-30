"""Builds an immutable RequestContext from parsed HTTP data and redacts secrets."""

import re
import uuid
from collections.abc import Mapping
from datetime import UTC, datetime
from urllib.parse import parse_qsl

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.network.ip_utils import normalize_ip

REDACTED = "[REDACTED]"

_SENSITIVE_HEADERS = frozenset(
    {"authorization", "proxy-authorization", "cookie", "set-cookie", "x-api-key"}
)
_KEYS = r"password|passwd|pwd|secret|token|api[_-]?key"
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

    # Split by hand: "path?query#fragment". Path stays raw and undecoded.
    target = target.partition("#")[0]
    path, _, query = target.partition("?")

    query_params = {
        key: REDACTED if _SENSITIVE_KEY.search(key) else value
        for key, value in parse_qsl(query, keep_blank_values=True)
    }

    clean_headers: dict[str, str] = {}
    for name, value in list(headers.items())[: config.max_header_count]:
        name = name.lower()
        clean_headers[name] = REDACTED if name in _SENSITIVE_HEADERS else value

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
