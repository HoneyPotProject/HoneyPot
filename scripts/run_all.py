
# Starts the honeypot management API.
from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    # Render provides PORT automatically.
    is_render = bool(os.environ.get("PORT"))

    if is_render:
        host = "0.0.0.0"
        port = os.environ["PORT"]
    else:
        host = os.environ.get("MANAGEMENT_HOST", "127.0.0.1")
        port = os.environ.get("MANAGEMENT_PORT", "8000")

    print(f"Starting management API on {host}:{port}", flush=True)

    cmd = [
        sys.executable,
        "-m",
        "uvicorn",
        "backend.main:app",
        "--host",
        host,
        "--port",
        port,
    ]

    raise SystemExit(subprocess.call(cmd, cwd=ROOT))


if __name__ == "__main__":
    main()
