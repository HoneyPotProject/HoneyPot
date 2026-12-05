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
            "127.0.0.1",
            "--port",
            "8000",
        ],
        cwd=ROOT,
        env=api_env,
    )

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
