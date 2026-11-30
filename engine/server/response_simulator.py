"""Generates believable low-interaction HTTP decoy responses without touching host files."""

from dataclasses import dataclass

_LOGIN_HTML = (
    "<!doctype html><html><head><title>Sign In</title></head>"
    "<body><h1>Portal Login</h1>"
    '<form method="post" action="/login">'
    '<input name="username" type="text" placeholder="Username"/>'
    '<input name="password" type="password" placeholder="Password"/>'
    '<button type="submit">Login</button></form></body></html>'
)

_HOME_HTML = (
    "<!doctype html><html><head><title>Home</title></head>"
    "<body><h1>Service Portal</h1><p>Welcome.</p></body></html>"
)

_ADMIN_HTML = (
    "<!doctype html><html><head><title>403 Forbidden</title></head>"
    "<body><h1>403 Forbidden</h1><p>Access denied.</p></body></html>"
)

_NOT_FOUND_HTML = (
    "<!doctype html><html><head><title>404 Not Found</title></head>"
    "<body><h1>404 Not Found</h1></body></html>"
)


@dataclass(frozen=True)
class SimulatedResponse:
    status_code: int
    reason: str
    body: str
    content_type: str = "text/html; charset=utf-8"

    def to_bytes(self) -> bytes:
        payload = self.body.encode("utf-8")
        headers = (
            f"HTTP/1.1 {self.status_code} {self.reason}\r\n"
            f"Content-Type: {self.content_type}\r\n"
            f"Content-Length: {len(payload)}\r\n"
            "Connection: close\r\n"
            "\r\n"
        ).encode("ascii")
        return headers + payload


class ResponseSimulator:
    """Returns static fake HTTP responses immediately."""

    def build_response(self, method: str, path: str) -> SimulatedResponse:
        clean_path = (path or "/").split("?", 1)[0].rstrip("/").lower() or "/"
        if clean_path == "/":
            return SimulatedResponse(200, "OK", _HOME_HTML)
        if clean_path in ("/login", "/signin"):
            if method.upper() == "POST":
                return SimulatedResponse(401, "Unauthorized", "Invalid credentials", "text/plain")
            return SimulatedResponse(200, "OK", _LOGIN_HTML)
        if clean_path.startswith("/admin") or clean_path in ("/.env", "/.git/config"):
            return SimulatedResponse(403, "Forbidden", _ADMIN_HTML)
        return SimulatedResponse(404, "Not Found", _NOT_FOUND_HTML)
