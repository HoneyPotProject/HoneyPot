# Dynamic HoneyPort manager API: list, add, toggle, remove, and probe localhost HoneyPorts.

from __future__ import annotations

import asyncio
import socket
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.dependencies import get_db, require_auth
from backend.api.routes.system import read_external_runtime_status
from backend.config import settings
from backend.database.repository import SourceRepository
from backend.services.honeyport_store import load_honeyport_specs, save_honeyport_specs
from engine.network.connection_monitor import HoneyPortSpec, PRESET_DEFAULT_BANNERS

router = APIRouter()

ProtocolPreset = Literal["ftp", "ssh", "telnet", "mysql", "redis", "proxy", "tls", "elastic", "custom"]

# Pre-built harmless TLS ClientHello carrying SNI="internal-api.decoy.local"
def _build_tls_client_hello(sni: str = "internal-api.decoy.local") -> bytes:
    host_b = sni.encode("ascii")
    sni_entry = b"\x00" + len(host_b).to_bytes(2, "big") + host_b
    sni_list = len(sni_entry).to_bytes(2, "big") + sni_entry
    ext_sni = b"\x00\x00" + len(sni_list).to_bytes(2, "big") + sni_list
    exts = len(ext_sni).to_bytes(2, "big") + ext_sni
    # ver(2) + random(32) + sid(1) + ciphers(4) + comp(2) + exts
    body = b"\x03\x03" + (b"\x42" * 32) + b"\x00\x00\x02\x13\x01\x01\x00" + exts
    hs = b"\x01" + len(body).to_bytes(3, "big") + body
    return b"\x16\x03\x01" + len(hs).to_bytes(2, "big") + hs


class HoneyPortCreateIn(BaseModel):
    port: int = Field(ge=1024, le=65535)
    service_name: str = Field(min_length=2, max_length=50)
    protocol_preset: ProtocolPreset = "custom"
    banner: str = Field(default="", max_length=250)
    tarpit_ms: int = Field(default=0, ge=0, le=1500)


class HoneyPortUpdateIn(BaseModel):
    enabled: bool | None = None
    tarpit_ms: int | None = Field(default=None, ge=0, le=1500)
    banner: str | None = Field(default=None, max_length=250)


def _build_probe_for_preset(preset: str) -> bytes:
    p = preset.lower()
    if p == "ftp":
        return b"USER decoy_auditor\r\n"
    if p == "ssh":
        return b"SSH-2.0-HoneyGridProbe_1.0\r\n"
    if p == "telnet":
        return b"admin\r\n"
    if p == "redis":
        return b"INFO\r\n"
    if p == "proxy":
        return b"CONNECT internal-db:5432 HTTP/1.1\r\nHost: internal-db:5432\r\n\r\n"
    if p == "elastic":
        return b"GET / HTTP/1.1\r\nHost: localhost\r\nUser-Agent: HoneyGridProbe/1.0\r\n\r\n"
    if p == "tls":
        return _build_tls_client_hello("internal-vault.decoy.local")
    if p == "mysql":
        return b"\x0f\x00\x00\x01ping-decoy"
    return b"HELLO honeygrid-probe\r\n"


def _probe_local_honeyport(port: int, preset: str) -> dict:
    payload = _build_probe_for_preset(preset)
    banner_first = preset.lower() in ("ftp", "ssh", "telnet", "mysql")
    replies: list[bytes] = []
    with socket.create_connection(("127.0.0.1", port), timeout=2.0) as sock:
        sock.settimeout(0.55)
        if banner_first:
            try:
                pre = sock.recv(512)
                if pre:
                    replies.append(pre)
            except OSError:
                pass
        if payload:
            sock.sendall(payload)
        try:
            post = sock.recv(1024)
            if post:
                replies.append(post)
        except OSError:
            pass
    raw_reply = b"".join(replies).decode("latin-1", errors="replace").replace("\x00", ".")
    return {
        "port": port,
        "preset": preset,
        "probe_sent": payload[:80].decode("latin-1", errors="replace").strip(),
        "banner_reply": raw_reply[:600],
    }


async def _sync_embedded_if_active(specs: list[HoneyPortSpec]) -> None:
    try:
        from backend.main import _connection_monitor

        if _connection_monitor is not None:
            await _connection_monitor.sync_specs(specs)
    except Exception:
        pass


@router.get("/api/honeyports", tags=["HoneyPorts"])
async def list_honeyports(_auth=Depends(require_auth)):
    specs = load_honeyport_specs()
    live_by_port: dict[int, dict] = {}
    try:
        from backend.main import _connection_monitor

        if _connection_monitor is not None and _connection_monitor.running:
            for st in _connection_monitor.port_states:
                live_by_port[int(st["port"])] = st
    except Exception:
        pass

    if not live_by_port:
        external = read_external_runtime_status()
        if external and isinstance(external.get("honeyports"), list):
            for st in external["honeyports"]:
                if isinstance(st, dict) and st.get("port"):
                    live_by_port[int(st["port"])] = st

    items = []
    for spec in specs:
        live = live_by_port.get(spec.port, {})
        items.append(
            {
                "port": spec.port,
                "service_name": spec.service_name,
                "protocol_preset": spec.protocol_preset,
                "banner": spec.banner,
                "default_banner": PRESET_DEFAULT_BANNERS.get(spec.protocol_preset, ""),
                "tarpit_ms": spec.tarpit_ms,
                "enabled": spec.enabled,
                "listening": bool(live.get("listening", False)),
                "probe_count": int(live.get("probe_count", 0)),
                "last_client_banner": live.get("last_client_banner", ""),
                "last_sni": live.get("last_sni", ""),
            }
        )
    return {
        "honeyports": items,
        "total": len(items),
        "active_listening": sum(1 for i in items if i["listening"]),
        "presets": list(PRESET_DEFAULT_BANNERS.keys()),
    }


@router.post("/api/honeyports/add", tags=["HoneyPorts"])
async def add_honeyport(
    body: HoneyPortCreateIn,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require_auth),
):
    if body.port in (settings.MANAGEMENT_PORT, settings.HONEYPOT_PORT):
        raise HTTPException(status_code=400, detail="Port conflicts with core management or HTTP listener port.")

    specs = load_honeyport_specs()
    if any(s.port == body.port for s in specs):
        raise HTTPException(status_code=409, detail=f"HoneyPort {body.port} is already configured.")

    new_spec = HoneyPortSpec(
        port=body.port,
        service_name=body.service_name.strip(),
        protocol_preset=body.protocol_preset,
        banner=body.banner.strip(),
        tarpit_ms=body.tarpit_ms,
        enabled=True,
    )
    updated = save_honeyport_specs([*specs, new_spec])
    await _sync_embedded_if_active(updated)
    await SourceRepository.write_audit(
        db,
        actor=str(actor),
        action="honeyport_added",
        detail=f"port={new_spec.port} service={new_spec.service_name} preset={new_spec.protocol_preset} tarpit={new_spec.tarpit_ms}ms",
    )
    return {"status": "ok", "port": new_spec.port, "total": len(updated)}


@router.post("/api/honeyports/{port}/update", tags=["HoneyPorts"])
async def update_honeyport(
    port: int,
    body: HoneyPortUpdateIn,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require_auth),
):
    specs = load_honeyport_specs()
    found = False
    new_specs: list[HoneyPortSpec] = []
    for s in specs:
        if s.port == port:
            found = True
            new_specs.append(
                HoneyPortSpec(
                    port=s.port,
                    service_name=s.service_name,
                    protocol_preset=s.protocol_preset,
                    banner=s.banner if body.banner is None else body.banner.strip(),
                    tarpit_ms=s.tarpit_ms if body.tarpit_ms is None else body.tarpit_ms,
                    enabled=s.enabled if body.enabled is None else body.enabled,
                )
            )
        else:
            new_specs.append(s)

    if not found:
        raise HTTPException(status_code=404, detail="HoneyPort not found")

    updated = save_honeyport_specs(new_specs)
    await _sync_embedded_if_active(updated)
    await SourceRepository.write_audit(
        db,
        actor=str(actor),
        action="honeyport_updated",
        detail=f"port={port} enabled={body.enabled} tarpit={body.tarpit_ms}",
    )
    return {"status": "ok", "port": port}


@router.delete("/api/honeyports/{port}", tags=["HoneyPorts"])
async def remove_honeyport(
    port: int,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require_auth),
):
    specs = load_honeyport_specs()
    remaining = [s for s in specs if s.port != port]
    if len(remaining) == len(specs):
        raise HTTPException(status_code=404, detail="HoneyPort not found")

    updated = save_honeyport_specs(remaining)
    await _sync_embedded_if_active(updated)
    await SourceRepository.write_audit(
        db,
        actor=str(actor),
        action="honeyport_removed",
        detail=f"port={port}",
    )
    return {"status": "ok", "removed_port": port, "total": len(updated)}


@router.post("/api/honeyports/{port}/probe", tags=["HoneyPorts"])
async def probe_honeyport_endpoint(
    port: int,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require_auth),
):
    specs = load_honeyport_specs()
    spec = next((s for s in specs if s.port == port), None)
    if spec is None:
        raise HTTPException(status_code=404, detail="HoneyPort not configured")
    try:
        res = await asyncio.to_thread(_probe_local_honeyport, port, spec.protocol_preset)
    except OSError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"HoneyPort 127.0.0.1:{port} is not listening right now ({exc}).",
        ) from exc

    await SourceRepository.write_audit(
        db,
        actor=str(actor),
        action="honeyport_probed",
        detail=f"port={port} preset={spec.protocol_preset}",
        source_ip="127.0.0.1",
    )
    return res
