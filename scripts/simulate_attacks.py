# Sends harmless test payloads to your own local honeypot, so you can demo and test.
#
# Usage:
#   python scripts/simulate_attacks.py                      # run every scenario
#   python scripts/simulate_attacks.py --scenario injection
#   python scripts/simulate_attacks.py --list
#
# Only text is sent. Nothing here executes anything. Use it against
# 127.0.0.1 or a machine/VM you own.

from __future__ import annotations

import argparse
import ipaddress
import socket
import sys
import time
from typing import Callable


# ---------------------------------------------------------------- helpers

def build_request(
    method: str,
    path: str,
    body: bytes = b"",
    headers: dict[str, str] | None = None,
    host_header: str | None = "localhost",
) -> bytes:
    """Build a raw HTTP/1.1 request. Content-Length is computed, never typed by hand."""
    lines = [f"{method} {path} HTTP/1.1"]
    if host_header is not None:
        lines.append(f"Host: {host_header}")
    for key, value in (headers or {}).items():
        lines.append(f"{key}: {value}")
    if body:
        lines.append(f"Content-Length: {len(body)}")
    lines.append("Connection: close")
    head = "\r\n".join(lines) + "\r\n\r\n"
    return head.encode("latin-1") + body


def form_post(path: str, fields: str) -> bytes:
    return build_request(
        "POST",
        path,
        body=fields.encode(),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )


def send(host: str, port: int, payload: bytes) -> str:
    """Send one request on its own connection and return the response status line."""
    with socket.create_connection((host, port), timeout=3) as sock:
        sock.sendall(payload)
        sock.settimeout(2)
        try:
            data = sock.recv(1024)
        except OSError:
            return "(no response)"
    first_line = data.split(b"\r\n", 1)[0].decode("latin-1", "replace")
    return first_line or "(empty response)"


def describe(payload: bytes) -> str:
    parts = payload.split(b" ", 2)
    return f"{parts[0].decode()} {parts[1].decode('latin-1')}"


# -------------------------------------------------------------- scenarios

def scenario_normal() -> list[bytes]:
    """Legitimate traffic. Should produce no (or very few) events."""
    return [
        build_request("GET", "/"),
        build_request("GET", "/login"),
        build_request("GET", "/search?q=select+a+laptop"),
        build_request("GET", "/blog/sql-basics"),
        build_request("GET", "/files/report..v2.pdf"),
    ]


def scenario_directory_scan() -> list[bytes]:
    return [
        build_request("GET", p)
        for p in ("/.env", "/.git/config", "/wp-admin", "/phpmyadmin", "/admin", "/backup.zip")
    ]


def scenario_injection() -> list[bytes]:
    return [
        build_request("GET", "/search?q=1'+OR+1%3D1--"),
        build_request("GET", "/search?id=1+UNION+SELECT+null,null"),
        build_request("GET", "/q?x=%3Cscript%3Ealert(1)%3C/script%3E"),
        build_request("GET", "/static/..%2f..%2f..%2fetc/passwd"),
        build_request("GET", "/run?cmd=%3Bid%3Bcat+/etc/passwd"),
    ]


def scenario_login_burst() -> list[bytes]:
    """6 login POSTs, just over the brute-force starting threshold (5 per 60 s)."""
    return [
        form_post("/login", f"username=admin&password=guess{i}") for i in range(6)
    ]


def scenario_enumeration() -> list[bytes]:
    """18 distinct paths, over the endpoint-enumeration starting threshold (15 per 60 s)."""
    words = [
        "api", "backup", "config", "console", "dashboard", "db", "debug", "dev",
        "download", "export", "files", "internal", "manager", "old", "private",
        "staging", "test", "upload",
    ]
    return [build_request("GET", f"/{w}") for w in words]


def scenario_suspicious() -> list[bytes]:
    return [
        build_request("TRACE", "/"),
        build_request("GET", "/", host_header=None),  # missing Host header
        build_request("GET", "/", headers={"User-Agent": "sqlmap/1.7"}),
        build_request("GET", "/" + "a" * 3000),       # oversized URL
    ]


def scenario_command_injection() -> list[bytes]:
    """Covers semicolon, pipe, newline, subshell, IFS bypass, Windows, and Shellshock."""
    return [
        build_request("GET", "/run?cmd=%3Bid%3Bcat+/etc/passwd"),
        build_request("GET", "/ping?host=127.0.0.1%7Cwhoami"),
        build_request("GET", "/ping?host=127.0.0.1%0aid"),
        build_request("GET", "/run?cmd=$(uname+-a)"),
        build_request("GET", "/run?cmd=cat${IFS}/etc/passwd"),
        build_request("GET", "/run?cmd=%26+cmd.exe+/c+whoami"),
        build_request("GET", "/cgi-bin/status", headers={"User-Agent": "() { :; }; /bin/bash -c id"}),
    ]


SCENARIOS: dict[str, Callable[[], list[bytes]]] = {
    "normal": scenario_normal,
    "directory": scenario_directory_scan,
    "injection": scenario_injection,
    "command_injection": scenario_command_injection,
    "login": scenario_login_burst,
    "enumeration": scenario_enumeration,
    "suspicious": scenario_suspicious,
}


def port_sweep(host: str, ports: list[int]) -> None:
    """Connect-style sweep of the decoy ports (connect, then close)."""
    for port in ports:
        try:
            with socket.create_connection((host, port), timeout=1):
                print(f"  port {port}: open")
        except OSError:
            print(f"  port {port}: closed (is ENABLE_DECOY_PORTS on?)")
        time.sleep(0.05)


# ------------------------------------------------------------------- main

def is_local_target(host: str) -> bool:
    try:
        addr = ipaddress.ip_address(socket.gethostbyname(host))
    except (OSError, ValueError):
        return False
    return addr.is_loopback or addr.is_private


def main() -> int:
    parser = argparse.ArgumentParser(description="Send harmless probes to your own honeypot")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument(
        "--scenario",
        default="all",
        choices=["all", "portsweep", *SCENARIOS],
        help="which scenario to run (default: all)",
    )
    parser.add_argument(
        "--decoy-ports",
        default="2222,2121,3307,8081,9090",
        help="comma-separated ports for the portsweep scenario",
    )
    parser.add_argument("--delay", type=float, default=0.1, help="seconds between requests")
    parser.add_argument("--list", action="store_true", help="list scenarios and exit")
    parser.add_argument(
        "--i-own-this-host",
        action="store_true",
        help="required to target a non-local, non-private address",
    )
    args = parser.parse_args()

    if args.list:
        for name, fn in SCENARIOS.items():
            print(f"{name:12} {len(fn())} requests")
        print(f"{'portsweep':12} connects to --decoy-ports")
        return 0

    if not is_local_target(args.host) and not args.i_own_this_host:
        print(
            f"Refusing to target {args.host}: not loopback or private. "
            "Only test systems you own; pass --i-own-this-host to override.",
            file=sys.stderr,
        )
        return 2

    names = list(SCENARIOS) if args.scenario == "all" else [args.scenario]

    try:
        for name in names:
            if name == "portsweep":
                continue
            print(f"\n== {name} ==")
            for payload in SCENARIOS[name]():
                status = send(args.host, args.port, payload)
                print(f"  {describe(payload)[:70]:70} -> {status}")
                time.sleep(args.delay)

        if args.scenario in ("all", "portsweep"):
            print("\n== portsweep ==")
            ports = [int(p) for p in args.decoy_ports.split(",") if p.strip()]
            port_sweep(args.host, ports)
    except ConnectionRefusedError:
        print(
            f"\nConnection refused on {args.host}:{args.port}. "
            "Start the honeypot engine first (scripts/run_all.py).",
            file=sys.stderr,
        )
        return 1
    except OSError as exc:
        print(f"\nNetwork error: {exc}", file=sys.stderr)
        return 1

    print("\nDone.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())