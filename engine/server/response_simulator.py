"""Returns pre-built fake HTTP responses. Never executes input, never reads host files."""

from __future__ import annotations

_HTML_LOGIN = b"""<!DOCTYPE html>
<html>
<head><title>System Login</title></head>
<body>
<h2>Authentication Required</h2>
<form method="POST" action="/login">
  <label>Username: <input type="text" name="username"/></label><br/>
  <label>Password: <input type="password" name="password"/></label><br/>
  <button type="submit">Sign In</button>
</form>
</body>
</html>"""

_HTML_FORBIDDEN = b"""<!DOCTYPE html>
<html>
<head><title>403 Forbidden</title></head>
<body><h1>403 Forbidden</h1><p>Access denied to this administrative resource.</p></body>
</html>"""

_HTML_NOT_FOUND = b"""<!DOCTYPE html>
<html>
<head><title>404 Not Found</title></head>
<body><h1>404 Not Found</h1><p>The requested URL was not found on this server.</p></body>
</html>"""

_ROBOTS_TXT = b"""User-agent: *
Disallow: /admin
Disallow: /wp-admin
Disallow: /backup
Disallow: /.git
"""


_HTML_DIAGNOSTIC = b"""<!DOCTYPE html>
<html>
<head><title>Network Diagnostics</title></head>
<body>
<h2>System Network Utility</h2>
<form method="POST" action="/ping">
  <label>Target Host: <input type="text" name="host" placeholder="127.0.0.1"/></label>
  <button type="submit">Run Check</button>
</form>
</body>
</html>"""

_JSON_CMD_ERROR = b'{"status":"error","code":400,"message":"Invalid or missing command parameter"}'


def simulate_response(path: str, method: str = "GET") -> bytes:
    """Generate a realistic fake HTTP response byte string."""
    clean_path = path.lower().split("?")[0].rstrip("/") or "/"
    upper_method = method.upper()

    if clean_path in ("/login", "/wp-login.php", "/signin"):
        body = _HTML_LOGIN
        status = b"200 OK"
        content_type = b"text/html; charset=utf-8"
    elif clean_path in ("/admin", "/administrator", "/wp-admin", "/cpanel", "/manager"):
        body = _HTML_FORBIDDEN
        status = b"403 Forbidden"
        content_type = b"text/html; charset=utf-8"
    elif clean_path in ("/ping", "/run", "/exec", "/cmd", "/shell"):
        if upper_method == "POST":
            body = _JSON_CMD_ERROR
            status = b"400 Bad Request"
            content_type = b"application/json"
        else:
            body = _HTML_DIAGNOSTIC
            status = b"200 OK"
            content_type = b"text/html; charset=utf-8"
    elif clean_path.startswith("/cgi-bin") or clean_path in ("/api/ping", "/api/diag"):
        body = _JSON_CMD_ERROR
        status = b"403 Forbidden"
        content_type = b"application/json"
    elif clean_path == "/robots.txt":
        body = _ROBOTS_TXT
        status = b"200 OK"
        content_type = b"text/plain"
    else:
        body = _HTML_NOT_FOUND
        status = b"404 Not Found"
        content_type = b"text/html; charset=utf-8"

    payload_body = b"" if upper_method == "HEAD" else body
    response = (
        b"HTTP/1.1 " + status + b"\r\n"
        b"Server: Apache/2.4.52 (Ubuntu)\r\n"
        b"Content-Type: " + content_type + b"\r\n"
        b"Content-Length: " + str(len(body)).encode("ascii") + b"\r\n"
        b"Connection: close\r\n"
        b"\r\n"
        + payload_body
    )
    return response
