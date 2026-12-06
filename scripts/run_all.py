# Starts the honeypot listener and management API together for local development.

from __future__ import annotations

import argparse
import os
from pathlib import Path
import socket
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.config import settings  # noqa: E402
from backend.services.honeyport_store import load_honeyport_specs  # noqa: E402


def _active_decoy_ports() -> tuple[int, ...]:
    specs = [s.port for s in load_honeyport_specs() if s.enabled]
    return tuple(specs) if specs else (2121, 2222, 2323, 3307, 6380, 8081, 8443, 9201)


def _port_in_use(host: str, port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        try:
            sock.bind((host, port))
            return False
        except OSError:
            return True


def _free_ports_windows(ports: list[int]) -> None:
    port_list = ",".join(str(p) for p in ports)
    cmd = (
        f"Get-NetTCPConnection -LocalPort {port_list} -State Listen -ErrorAction SilentlyContinue "
        "| Select-Object -ExpandProperty OwningProcess -Unique "
        "| Where-Object { $_ -and $_ -ne $PID } "
        "| ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue }"
    )
    subprocess.run(["powershell", "-NoProfile", "-Command", cmd], check=False)


def main() -> None:
    parser = argparse.ArgumentParser(description="Start HoneyPot listener + Onyx dashboard/API")
    parser.add_argument(
        "--replace",
        action="store_true",
        help="Stop any existing local process listening on the HoneyPot/API ports before starting",
    )
    parser.add_argument(
        "--public",
        action="store_true",
        help="Bind the attacker-facing HoneyPort on 0.0.0.0 so LAN/external callers can enter (Dashboard stays 127.0.0.1)",
    )
    parser.add_argument(
        "--single-port",
        action="store_true",
        help="Open strictly 1 attacker entry HoneyPort (HTTP :8080) and disable secondary TCP decoy ports",
    )
    args = parser.parse_args()

    env = os.environ.copy()
    existing_pp = env.get("PYTHONPATH", "")
    env["PYTHONPATH"] = f"{ROOT}{os.pathsep}{existing_pp}" if existing_pp else str(ROOT)
    if args.public:
        env["HONEYPOT_HOST"] = "0.0.0.0"
    if args.single_port:
        env["ENABLE_DECOY_PORTS"] = "false"

    mgmt_host = env.get("MANAGEMENT_HOST", settings.MANAGEMENT_HOST)
    mgmt_port = int(env.get("MANAGEMENT_PORT", str(settings.MANAGEMENT_PORT)))
    hp_host = env.get("HONEYPOT_HOST", settings.HONEYPOT_HOST)
    hp_port = int(env.get("HONEYPOT_PORT", str(settings.HONEYPOT_PORT)))
    decoy_enabled = env.get("ENABLE_DECOY_PORTS", str(settings.ENABLE_DECOY_PORTS)).lower() in (
        "1",
        "true",
        "yes",
    )

    decoy_ports = _active_decoy_ports()
    required_ports = [mgmt_port, hp_port]
    if decoy_enabled:
        required_ports.extend(decoy_ports)

    busy = [p for p in required_ports if _port_in_use(hp_host, p) or _port_in_use(mgmt_host, p)]
    if busy:
        if args.replace and os.name == "nt":
            print(f"Stopping previous processes on port(s): {busy} ...")
            _free_ports_windows(busy)
            time.sleep(0.8)
            busy = [p for p in required_ports if _port_in_use(hp_host, p) or _port_in_use(mgmt_host, p)]
        if busy:
            print(f"ERROR: Port(s) {busy} already in use (WinError 10048).")
            print("Another HoneyPot/API instance is already running.")
            print("Fix: run  python .\\scripts\\run_all.py --replace")
            print(
                "Or run in PowerShell:\n"
                "  Get-NetTCPConnection -LocalPort 8000,8080 -State Listen "
                "| ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }"
            )
            raise SystemExit(1)

    api_env = env.copy()
    api_env["HONEYPOT_DISABLE_EMBEDDED"] = "true"

    honeypot_proc = subprocess.Popen(
        [sys.executable, "-m", "scripts.run_honeypot"],
        cwd=ROOT,
        env=env,
    )
    api_proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "backend.main:app",
            "--host",
            mgmt_host,
            "--port",
            str(mgmt_port),
        ],
        cwd=ROOT,
        env=api_env,
    )

    print("HoneyGrid running:")
    print(f"  Dashboard & API : http://{mgmt_host}:{mgmt_port} (Protected)")
    if hp_host == "0.0.0.0":
        try:
            lan_ip = socket.gethostbyname(socket.gethostname())
        except OSError:
            lan_ip = "0.0.0.0"
        print(f"  Open HoneyPort  : http://0.0.0.0:{hp_port} (LAN Entry: http://{lan_ip}:{hp_port})")
    else:
        print(f"  Open HoneyPort  : http://{hp_host}:{hp_port}")
    if decoy_enabled:
        print(f"  HoneyPorts TCP  : {', '.join(str(p) for p in decoy_ports)}")

    try:
        while True:
            hp_code = honeypot_proc.poll()
            api_code = api_proc.poll()
            if hp_code is not None:
                raise SystemExit(hp_code)
            if api_code is not None:
                raise SystemExit(api_code)
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        for proc in (honeypot_proc, api_proc):
            if proc.poll() is None:
                proc.terminate()
        for proc in (honeypot_proc, api_proc):
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()


if __name__ == "__main__":
    main()
