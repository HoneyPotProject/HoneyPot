"""Sends harmless test payloads to your local honeypot only, grouped by named scenarios."""

from __future__ import annotations

import argparse
import socket
import time

LOCAL_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})

SCENARIOS: dict[str, list[bytes]] = {
    "directory": [
        b"GET /.env HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET /.git/config HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET /wp-admin HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET /phpmyadmin HTTP/1.1\r\nHost: localhost\r\n\r\n",
    ],
    "injection": [
        b"GET /search?q=1'+OR+1%3D1-- HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET /search?q=1'+UNION+SELECT+username,password+FROM+users-- HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET /q?x=%3Cscript%3Ealert(1)%3C/script%3E HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET /profile?bio=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E HTTP/1.1\r\nHost: localhost\r\n\r\n",
    ],
    "traversal": [
        b"GET /static/..%2f..%2fetc/passwd HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET /download?file=..%252f..%252fwindows%252fwin.ini HTTP/1.1\r\nHost: localhost\r\n\r\n",
    ],
    "command": [
        b"GET /run?cmd=%3Bid%3Bcat+/etc/passwd HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET /ping?host=127.0.0.1+%26%26+whoami HTTP/1.1\r\nHost: localhost\r\n\r\n",
    ],
    "bruteforce": [
        b"POST /login HTTP/1.1\r\nHost: localhost\r\nContent-Length: 29\r\n\r\nusername=admin&password=test1",
        b"POST /login HTTP/1.1\r\nHost: localhost\r\nContent-Length: 29\r\n\r\nusername=admin&password=test2",
        b"POST /login HTTP/1.1\r\nHost: localhost\r\nContent-Length: 29\r\n\r\nusername=admin&password=test3",
        b"POST /login HTTP/1.1\r\nHost: localhost\r\nContent-Length: 29\r\n\r\nusername=admin&password=test4",
        b"POST /login HTTP/1.1\r\nHost: localhost\r\nContent-Length: 29\r\n\r\nusername=admin&password=test5",
    ],
    "endpoint": [
        f"GET /probe-path-{i} HTTP/1.1\r\nHost: localhost\r\n\r\n".encode("ascii")
        for i in range(16)
    ],
    "suspicious": [
        b"TRACE / HTTP/1.1\r\nHost: localhost\r\n\r\n",
        b"GET / HTTP/1.1\r\nUser-Agent: sqlmap/1.7\r\n\r\n",
    ],
    "normal": [
        b"GET / HTTP/1.1\r\nHost: localhost\r\nUser-Agent: Mozilla/5.0\r\n\r\n",
        b"GET /search?q=select+a+laptop HTTP/1.1\r\nHost: localhost\r\nUser-Agent: Mozilla/5.0\r\n\r\n",
        b"GET /blog/intro-to-sql HTTP/1.1\r\nHost: localhost\r\nUser-Agent: Mozilla/5.0\r\n\r\n",
    ],
}

DECOY_PORTS = (2121, 2222, 3307, 8081, 8443)


def send(host: str, port: int, payload: bytes) -> int:
    if host not in LOCAL_HOSTS:
        raise ValueError("Safety guard: simulate_attacks only targets localhost.")
    with socket.create_connection((host, port), timeout=3) as sock:
        sock.sendall(payload)
        sock.settimeout(2)
        try:
            resp = sock.recv(1024)
            if resp.startswith(b"HTTP/1.1 "):
                return int(resp.split(b" ", 2)[1])
        except (OSError, ValueError, IndexError):
            pass
    return 0


def sweep_decoy_ports(host: str, *, delay: float = 0.03) -> list[dict]:
    if host not in LOCAL_HOSTS:
        raise ValueError("Safety guard: simulate_attacks only targets localhost.")
    results: list[dict] = []
    for port in DECOY_PORTS:
        connected = False
        try:
            with socket.create_connection((host, port), timeout=1.5):
                connected = True
        except OSError:
            connected = False
        results.append({"port": port, "connected": connected})
        if delay > 0:
            time.sleep(delay)
    return results


def run_scenario(
    host: str = "127.0.0.1",
    port: int = 8080,
    scenario: str = "all",
    *,
    delay: float = 0.03,
) -> dict:
    """Execute one named scenario (or 'all') against localhost and return a summary."""
    if host not in LOCAL_HOSTS:
        raise ValueError("Safety guard: simulate_attacks only targets localhost.")

    sent: list[dict] = []
    port_results: list[dict] = []

    if scenario == "portscan":
        port_results = sweep_decoy_ports(host, delay=delay)
    else:
        keys = list(SCENARIOS.keys()) if scenario == "all" else [scenario]
        for key in keys:
            if key not in SCENARIOS:
                raise ValueError(f"Unknown scenario: {key}")
            for payload in SCENARIOS[key]:
                status = send(host, port, payload)
                parts = payload.split(b" ")
                sent.append(
                    {
                        "scenario": key,
                        "method": parts[0].decode("ascii", errors="replace"),
                        "target": parts[1].decode("ascii", errors="replace"),
                        "status": status,
                    }
                )
                if delay > 0:
                    time.sleep(delay)
        if scenario == "all":
            port_results = sweep_decoy_ports(host, delay=delay)

    return {
        "scenario": scenario,
        "requests_sent": len(sent),
        "decoy_ports_probed": len(port_results),
        "decoy_ports_connected": sum(1 for r in port_results if r["connected"]),
        "samples": sent[:12],
        "port_results": port_results,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Send harmless local honeypot probes")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--delay", type=float, default=0.03)
    parser.add_argument(
        "--scenario",
        choices=["all", *SCENARIOS.keys(), "portscan"],
        default="all",
        help="Named probe scenario to execute against localhost only",
    )
    parser.add_argument("--list", action="store_true", help="List available scenarios and exit")
    args = parser.parse_args()

    if args.list:
        for name, items in SCENARIOS.items():
            print(f"{name}: {len(items)} request(s)")
        print(f"portscan: {len(DECOY_PORTS)} decoy TCP ports {DECOY_PORTS}")
        return

    summary = run_scenario(args.host, args.port, args.scenario, delay=args.delay)
    print(
        f"Scenario '{summary['scenario']}' complete: "
        f"{summary['requests_sent']} HTTP probe(s), "
        f"{summary['decoy_ports_connected']}/{summary['decoy_ports_probed']} decoy TCP port(s) connected."
    )


if __name__ == "__main__":
    main()
