"""Turn raw HTTP request bytes into an immutable RequestContext."""

from __future__ import annotations

import ipaddress
import logging
import re
import uuid
from datetime import UTC, datetime
from urllib.parse import parse_qs, urlsplit

from engine.core.config import EngineConfig
from engine.core.context import RequestContext

logger = logging.getLogger(__name__)

_REDACTED_HEADERS: frozenset[str] = frozenset({
    "authorization",
    "cookie",
    "set-cookie",
    "x-api-key",
    "x-auth-token",
    "proxy-authorization",
})

_REDACTED_FIELDS: frozenset[str] = frozenset({
    "password",
    "passwd",
    "pass",
    "secret",
    "token",
    "api_key",
    "apikey",
    "api-key",
    "access_token",
    "refresh_token",
    "credit_card",
    "creditcard",
    "ssn",
    "social_security",
})

_DEFAULT_CONFIG = EngineConfig()
_MAX_RAW_BYTES = 65_536


class RequestCollector:
    """Builds a safe, immutable RequestContext from raw request data."""

    def __init__(self, config: EngineConfig = _DEFAULT_CONFIG) -> None:
        self._config = config

    def collect(self, raw: bytes | str, source_ip: str, source_port: int = 0) -> RequestContext:
        """Parse raw HTTP bytes plus a source IP into a RequestContext."""
        validated_ip = self._validate_ip(source_ip)
        if isinstance(raw, str):
            raw_bytes = raw.encode("utf-8", "replace")
        else:
            raw_bytes = raw or b""

        raw_bytes = raw_bytes[:_MAX_RAW_BYTES]
        text = raw_bytes.decode("latin-1", "replace")
        header_blob, _, body = text.partition("\r\n\r\n")
        if "\r\n" not in header_blob and "\n" in header_blob:
            header_blob, _, body = text.partition("\n\n")
            lines = header_blob.split("\n")
        else:
            lines = header_blob.split("\r\n")

        request_line = lines[0].strip() if lines else ""
        method, raw_url, _version = self._parse_request_line(request_line)
        parsed = urlsplit(raw_url)
        path = parsed.path or "/"
        if len(path) > self._config.max_url_length:
            path = path[: self._config.max_url_length]
        query_params = self._parse_query(parsed.query)

        headers = self._parse_headers(lines[1:])
        truncated_body = body[: self._config.max_body_bytes]
        safe_headers = self._redact_headers(headers)
        safe_body = self._redact_body_fields(truncated_body)

        return RequestContext(
            source_ip=validated_ip,
            method=method,
            path=path,
            query_params=query_params,
            headers=safe_headers,
            body=safe_body,
            timestamp=datetime.now(UTC),
            request_id=str(uuid.uuid4()),
        )

    @staticmethod
    def _validate_ip(ip_str: str) -> str:
        addr = ipaddress.ip_address(ip_str.strip())
        return str(addr)

    @staticmethod
    def _parse_request_line(line: str) -> tuple[str, str, str]:
        parts = line.split()
        if len(parts) >= 2:
            method = parts[0].upper()
            url = parts[1]
            version = parts[2] if len(parts) > 2 else "HTTP/1.1"
            return method, url, version
        return "UNKNOWN", "/", "HTTP/1.1"

    def _parse_headers(self, lines: list[str]) -> dict[str, str]:
        headers: dict[str, str] = {}
        for raw_line in lines[: self._config.max_header_count]:
            if not raw_line or ":" not in raw_line:
                continue
            key, _, value = raw_line.partition(":")
            key = key.strip()
            value = value.strip()[: self._config.max_header_bytes]
            if key:
                headers[key.lower()] = value
        return headers

    @staticmethod
    def _parse_query(query_string: str) -> dict[str, str]:
        parsed = parse_qs(query_string, keep_blank_values=True)
        return {k: v[0] for k, v in parsed.items()}

    @staticmethod
    def _redact_headers(headers: dict[str, str]) -> dict[str, str]:
        safe: dict[str, str] = {}
        for key, value in headers.items():
            if key.lower() in _REDACTED_HEADERS:
                safe[key] = "[REDACTED]"
            else:
                safe[key] = value
        return safe

    @staticmethod
    def _redact_body_fields(body: str) -> str:
        result = body
        for field_name in _REDACTED_FIELDS:
            pattern_form = re.compile(
                rf"({re.escape(field_name)})=([^&\s]+)",
                re.IGNORECASE,
            )
            result = pattern_form.sub(r"\1=[REDACTED]", result)
            pattern_json = re.compile(
                rf'("{re.escape(field_name)}"\s*:\s*)"[^"]*"',
                re.IGNORECASE,
            )
            result = pattern_json.sub(r'\1"[REDACTED]"', result)
        return result
