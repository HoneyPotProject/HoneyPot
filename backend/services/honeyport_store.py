"""Persistent registry for dynamic interactive HoneyPorts shared by backend API and standalone engine."""

from __future__ import annotations

import json
import os
from pathlib import Path

from engine.network.connection_monitor import (
    DEFAULT_HONEYPORT_SPECS,
    HoneyPortSpec,
    default_spec_for_port,
)

ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = ROOT / "data" / "honeyports_config.json"


def _spec_from_dict(item: dict) -> HoneyPortSpec:
    port = int(item["port"])
    preset = str(item.get("protocol_preset") or "custom").lower()
    service_name = str(item.get("service_name") or f"decoy-{preset}-{port}")[:50]
    banner = str(item.get("banner") or "")[:300]
    tarpit_ms = max(0, min(int(item.get("tarpit_ms") or 0), 1500))
    enabled = bool(item.get("enabled", True))
    return HoneyPortSpec(
        port=port,
        service_name=service_name,
        protocol_preset=preset,
        banner=banner,
        tarpit_ms=tarpit_ms,
        enabled=enabled,
    )


def _config_file_path() -> Path:
    custom = os.getenv("HONEYPORTS_CONFIG_FILE", "").strip()
    return Path(custom) if custom else CONFIG_PATH


def get_config_mtime() -> float:
    path = _config_file_path()
    try:
        return path.stat().st_mtime if path.exists() else 0.0
    except OSError:
        return 0.0


def load_honeyport_specs() -> list[HoneyPortSpec]:
    """Load HoneyPort specs from disk (or DECOY_PORTS env override when set)."""
    env_ports = os.getenv("DECOY_PORTS", "").strip()
    if env_ports and not os.getenv("HONEYPORTS_CONFIG_FILE", "").strip():
        specs: list[HoneyPortSpec] = []
        for token in env_ports.split(","):
            token = token.strip()
            if token.isdigit():
                specs.append(default_spec_for_port(int(token)))
        return specs

    path = _config_file_path()
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(DEFAULT_HONEYPORT_SPECS, indent=2), encoding="utf-8")
        return [_spec_from_dict(d) for d in DEFAULT_HONEYPORT_SPECS]

    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(raw, list):
            return [_spec_from_dict(item) for item in raw if isinstance(item, dict) and item.get("port")]
    except Exception:
        pass
    return [_spec_from_dict(d) for d in DEFAULT_HONEYPORT_SPECS]


def save_honeyport_specs(specs: list[HoneyPortSpec]) -> list[HoneyPortSpec]:
    path = _config_file_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    ordered = sorted(specs, key=lambda s: s.port)
    payload = [
        {
            "port": s.port,
            "service_name": s.service_name,
            "protocol_preset": s.protocol_preset,
            "banner": s.banner,
            "tarpit_ms": s.tarpit_ms,
            "enabled": s.enabled,
        }
        for s in ordered
    ]
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    tmp.replace(path)
    return ordered
