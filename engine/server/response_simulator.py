"""Pre-built fake HTTP responses. Never reads disk or interpolates request data."""

from __future__ import annotations

from engine.core.context import RequestContext

_HEADERS = (
    "Server: nginx/1.24.0\r\n"
    "Content-Type: text/html; charset=utf-8\r\n"
    "Connection: close\r\n"
    "X-Content-Type-Options: nosniff\r\n"
)

_LOGIN_BODY = (
    b"<!DOCTYPE html><html><head><title>Sign in</title></head>"
    b"<body><h1>Account login</h1>"
    b"<form method='post' action='/login'>"
    b"<input name='username'/><input type='password' name='password'/>"
    b"<button type='submit'>Sign in</button></form></body></html>"
)

_WP_BODY = (
    b"<!DOCTYPE html><html><head><title>WordPress &rsaquo; Log In</title></head>"
    b"<body><form name='loginform' method='post' action='/wp-login.php'>"
    b"<input name='log'/><input type='password' name='pwd'/>"
    b"<input type='submit' value='Log In'/></form></body></html>"
)

_FORBIDDEN_BODY = b"<!DOCTYPE html><html><body><h1>403 Forbidden</h1></body></html>"
_NOT_FOUND_BODY = b"<!DOCTYPE html><html><body><h1>404 Not Found</h1></body></html>"
_BAD_REQUEST_BODY = b"<!DOCTYPE html><html><body><h1>400 Bad Request</h1></body></html>"


def _pack(status: str, body: bytes) -> bytes:
    header = (
        f"HTTP/1.1 {status}\r\n"
        f"{_HEADERS}"
        f"Content-Length: {len(body)}\r\n"
        "\r\n"
    )
    return header.encode("ascii") + body


_RESPONSES = {
    "login": _pack("200 OK", _LOGIN_BODY),
    "wp": _pack("200 OK", _WP_BODY),
    "forbidden": _pack("403 Forbidden", _FORBIDDEN_BODY),
    "not_found": _pack("404 Not Found", _NOT_FOUND_BODY),
    "bad_request": _pack("400 Bad Request", _BAD_REQUEST_BODY),
}


class ResponseSimulator:
    def respond(self, context: RequestContext | None) -> bytes:
        if context is None:
            return _RESPONSES["bad_request"]
        path = (context.path or "/").lower().rstrip("/") or "/"
        if path in {"/login", "/signin", "/user/login"}:
            return _RESPONSES["login"]
        if path.startswith("/wp-admin") or path == "/wp-login.php":
            return _RESPONSES["wp"]
        if path == "/admin" or path.startswith("/admin/"):
            return _RESPONSES["forbidden"]
        return _RESPONSES["not_found"]
