"""Generates believable low-interaction HTTP decoy responses without touching host files."""

from dataclasses import dataclass
import hashlib

_LOGIN_HTML = (
    "<!doctype html><html><head><title>Portal Sign In</title></head>"
    "<body><h1>Enterprise Gateway Login</h1>"
    '<form method="post" action="/login">'
    '<input name="username" type="text" placeholder="Username"/>'
    '<input name="password" type="password" placeholder="Password"/>'
    '<button type="submit">Login</button></form></body></html>'
)

_WP_LOGIN_HTML = (
    "<!doctype html><html><head><title>Log In &lsaquo; Intranet Portal &#8212; WordPress</title></head>"
    "<body><h1>WordPress Portal</h1>"
    '<form method="post" action="/wp-login.php">'
    '<input name="log" type="text" placeholder="Username or Email"/>'
    '<input name="pwd" type="password" placeholder="Password"/>'
    '<button type="submit">Log In</button></form></body></html>'
)

_PHPMYADMIN_HTML = (
    "<!doctype html><html><head><title>phpMyAdmin 5.2</title></head>"
    "<body><h1>phpMyAdmin</h1><p>Access restricted to internal subnet.</p></body></html>"
)

_HOME_HTML = (
    "<!doctype html><html><head><title>Enterprise Core Gateway // Staging</title></head>"
    "<body><h1>Internal Service Gateway v2.4.1</h1>"
    "<p>Environment: staging-eu-west | Node: gw-edge-01.internal.local | Build: 2026.12</p>"
    "<ul>"
    '<li><a href="/login">Operator Sign In Portal</a></li>'
    '<li><a href="/console">Web Ops Diagnostics Console</a></li>'
    '<li><a href="/api/status">Gateway Status API (/api/status)</a></li>'
    '<li><a href="/api/v1/users">Service Directory (/api/v1/users)</a></li>'
    '<li><a href="/robots.txt">Crawler Directives (/robots.txt)</a></li>'
    "</ul></body></html>"
)

_CONSOLE_HTML = (
    "<!doctype html><html><head><title>Ops Diagnostics Console</title></head>"
    "<body><h1>Gateway Diagnostics Terminal</h1>"
    "<p>Restricted to internal engineering. Session cookie logged.</p>"
    '<form method="post" action="/console">'
    '<input name="cmd" type="text" placeholder="ping / status / id"/>'
    '<button type="submit">Run Diagnostic</button></form></body></html>'
)

_FAKE_CONSOLE_OUTPUT = (
    '{"status":"ok","node":"gw-edge-01.internal.local",'
    '"uid":"uid=1001(svc_portal) gid=1001(svc_portal)",'
    '"uname":"Linux gw-edge-01 6.1.0-18-amd64 #1 SMP","env_hint":"staging-decoy"}'
)

_ADMIN_HTML = (
    "<!doctype html><html><head><title>403 Forbidden</title></head>"
    "<body><h1>403 Forbidden</h1><p>Access denied by gateway policy.</p></body></html>"
)

_NOT_FOUND_HTML = (
    "<!doctype html><html><head><title>404 Not Found</title></head>"
    "<body><h1>404 Not Found</h1></body></html>"
)

_ROBOTS_TXT = (
    "User-agent: *\n"
    "Disallow: /admin/\n"
    "Disallow: /backup/\n"
    "Disallow: /api/v1/internal/\n"
    "Disallow: /phpmyadmin/\n"
)

_SITEMAP_XML = (
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    "  <url><loc>/login</loc></url>\n"
    "  <url><loc>/api/status</loc></url>\n"
    "</urlset>"
)

_FAKE_API_STATUS = '{"status":"ok","service":"portal-gateway","version":"2.4.1","env":"staging"}'

_FAKE_USERS_HONEYTOKEN = (
    '{"users":[{"id":1,"username":"svc_readonly","role":"viewer"}],'
    '"token_hint":"HONEYTOKEN_DECOY_0000_DO_NOT_USE"}'
)

_AWS_CREDENTIALS_CANARY = (
    "[default]\n"
    "aws_access_key_id = AKIA_DECOY_HONEYGRID_0000\n"
    "aws_secret_access_key = hp_canary_decoy_0000000000000000\n"
    "region = us-east-1\n"
)

_AWS_IMDS_CREDENTIALS_JSON = (
    '{"Code":"Success","Type":"AWS-HMAC","AccessKeyId":"AKIA_DECOY_HONEYGRID_0000",'
    '"SecretAccessKey":"hp_canary_decoy_0000000000000000","Token":"HONEYTOKEN_DECOY_0000_DO_NOT_USE"}'
)

_GIT_CONFIG_CANARY = (
    "[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n"
    "[remote \"origin\"]\n\turl = ssh://git@repo-decoy.internal.local/core.git\n"
)

_ACTUATOR_ENV_CANARY = (
    '{"activeProfiles":["staging-decoy"],"propertySources":[{"name":"decoyConfig",'
    '"properties":{"app.canary.token":{"value":"hp_canary_decoy"}}}]}\n'
)

_GRAPHQL_DECOY = '{"errors":[{"message":"PersistedQueryNotFound","extensions":{"code":"PERSISTED_QUERY_NOT_FOUND"}}]}'


def _decoy_trap_id(path: str) -> str:
    return hashlib.sha256(f"hp-decoy:{path}".encode("utf-8")).hexdigest()[:16]


@dataclass(frozen=True)
class SimulatedResponse:
    status_code: int
    reason: str
    body: str
    content_type: str = "text/html; charset=utf-8"
    lure_name: str = "not_found_decoy"
    extra_headers: tuple[tuple[str, str], ...] = ()

    def to_bytes(self) -> bytes:
        payload = self.body.encode("utf-8")
        lines = [
            f"HTTP/1.1 {self.status_code} {self.reason}",
            "Server: nginx/1.24.0",
            f"Content-Type: {self.content_type}",
            f"Content-Length: {len(payload)}",
            "X-Frame-Options: SAMEORIGIN",
        ]
        for k, v in self.extra_headers:
            lines.append(f"{k}: {v}")
        lines.append("Connection: close")
        headers = ("\r\n".join(lines) + "\r\n\r\n").encode("ascii")
        return headers + payload


class ResponseSimulator:
    """Returns static believable fake HTTP responses and lures immediately."""

    def build_response(self, method: str, path: str) -> SimulatedResponse:
        clean_path = (path or "/").split("?", 1)[0].rstrip("/").lower() or "/"
        trap_cookie = ("Set-Cookie", f"hp_decoy_sid={_decoy_trap_id(clean_path)}; Path=/; HttpOnly")

        if clean_path == "/":
            return SimulatedResponse(200, "OK", _HOME_HTML, lure_name="portal_home", extra_headers=(trap_cookie,))
        if clean_path == "/robots.txt":
            return SimulatedResponse(200, "OK", _ROBOTS_TXT, "text/plain; charset=utf-8", lure_name="robots_lure")
        if clean_path == "/sitemap.xml":
            return SimulatedResponse(200, "OK", _SITEMAP_XML, "application/xml; charset=utf-8", lure_name="sitemap_lure")
        if clean_path in ("/console", "/terminal"):
            if method.upper() == "POST":
                return SimulatedResponse(200, "OK", _FAKE_CONSOLE_OUTPUT, "application/json", lure_name="ops_console_decoy")
            return SimulatedResponse(200, "OK", _CONSOLE_HTML, lure_name="ops_console_decoy", extra_headers=(trap_cookie,))
        if clean_path == "/api/tools":
            return SimulatedResponse(200, "OK", _FAKE_CONSOLE_OUTPUT, "application/json", lure_name="ops_tools_decoy")
        if clean_path == "/api/status":
            return SimulatedResponse(200, "OK", _FAKE_API_STATUS, "application/json", lure_name="api_status_stub")
        if clean_path in ("/api/users", "/api/v1/users"):
            return SimulatedResponse(200, "OK", _FAKE_USERS_HONEYTOKEN, "application/json", lure_name="honeytoken_users_json")
        if clean_path == "/.aws/credentials":
            return SimulatedResponse(200, "OK", _AWS_CREDENTIALS_CANARY, "text/plain; charset=utf-8", lure_name="aws_credentials_canary")
        if clean_path in ("/latest/meta-data", "/latest/meta-data/iam/security-credentials"):
            return SimulatedResponse(200, "OK", "honeygrid-decoy-role\n", "text/plain; charset=utf-8", lure_name="aws_imds_canary")
        if clean_path.startswith("/latest/meta-data/iam/security-credentials/"):
            return SimulatedResponse(200, "OK", _AWS_IMDS_CREDENTIALS_JSON, "application/json", lure_name="aws_imds_canary")
        if clean_path == "/.git/config":
            return SimulatedResponse(200, "OK", _GIT_CONFIG_CANARY, "text/plain; charset=utf-8", lure_name="git_config_canary")
        if clean_path in ("/actuator/env", "/api/v1/internal/config"):
            return SimulatedResponse(200, "OK", _ACTUATOR_ENV_CANARY, "application/json", lure_name="actuator_canary_json")
        if clean_path == "/graphql":
            return SimulatedResponse(400, "Bad Request", _GRAPHQL_DECOY, "application/json", lure_name="graphql_decoy")
        if clean_path == "/wp-login.php":
            if method.upper() == "POST":
                return SimulatedResponse(401, "Unauthorized", "ERROR: Invalid username or password.", "text/plain", lure_name="wp_login_reject")
            return SimulatedResponse(200, "OK", _WP_LOGIN_HTML, lure_name="wordpress_login_decoy", extra_headers=(trap_cookie,))
        if clean_path.startswith("/phpmyadmin"):
            return SimulatedResponse(403, "Forbidden", _PHPMYADMIN_HTML, lure_name="phpmyadmin_forbidden")
        if clean_path in ("/login", "/signin"):
            if method.upper() == "POST":
                return SimulatedResponse(401, "Unauthorized", "Invalid credentials", "text/plain", lure_name="login_reject")
            return SimulatedResponse(200, "OK", _LOGIN_HTML, lure_name="portal_login_decoy", extra_headers=(trap_cookie,))
        if clean_path.startswith("/admin") or clean_path in ("/.env", "/.git/config", "/.git/head", "/backup.zip"):
            return SimulatedResponse(403, "Forbidden", _ADMIN_HTML, lure_name="restricted_resource_403")
        return SimulatedResponse(404, "Not Found", _NOT_FOUND_HTML, lure_name="generic_404")
