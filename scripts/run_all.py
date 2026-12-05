# Starts the honeypot listener and management API together for local development.

from __future__ import annotations

import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    env = os.environ.copy()
    api_env = env.copy()
    api_env["HONEYPOT_DISABLE_EMBEDDED"] = "true"

    mgmt_host = env.get("MANAGEMENT_HOST", "127.0.0.1")
    mgmt_port = env.get("MANAGEMENT_PORT", "8000")
    hp_host = env.get("HONEYPOT_HOST", "127.0.0.1")
    hp_port = env.get("HONEYPOT_PORT", "8080")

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
            mgmt_port,
        ],
        cwd=ROOT,
        env=api_env,
    )

    print("HoneyGrid running:")
    print(f"  Dashboard & API : http://{mgmt_host}:{mgmt_port}")
    print(f"  Honeypot HTTP   : http://{hp_host}:{hp_port}")
    print("  Decoy TCP Ports : 2121, 2222, 3307, 8081, 8443")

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
