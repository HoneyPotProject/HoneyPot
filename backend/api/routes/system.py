# GET /api/system/status, /api/system/metrics, /api/system/audit, and POST /api/system/simulate.

from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.dependencies import get_db, require_auth
from backend.config import settings
from backend.database.repository import EventRepository, SourceRepository

router = APIRouter()

DECOY_PORTS = tuple(
    int(p.strip()) for p in os.getenv("DECOY_PORTS", "2121,2222,3307,8081,8443").split(",") if p.strip()
)
STATUS_FILE = Path(__file__).resolve().parents[3] / "data" / "runtime_status.json"


def read_external_runtime_status(max_age_seconds: float = 10.0) -> dict | None:
    """Read fresh heartbeat status written by standalone scripts/run_honeypot.py."""
    try:
        if not STATUS_FILE.exists():
            return None
        data = json.loads(STATUS_FILE.read_text(encoding="utf-8"))
        if not data.get("honeypot_running"):
            return None
        if time.time() - float(data.get("updated_at", 0)) > max_age_seconds:
            return None
        return data
    except Exception:
        return None


class SimulateIn(BaseModel):
    scenario: Literal[
        "all",
        "directory",
        "sqli",
        "xss",
        "ssrf",
        "ssti",
        "api_abuse",
        "vpn_evasion",
        "injection",
        "traversal",
        "command",
        "bruteforce",
        "endpoint",
        "suspicious",
        "multivector",
        "honeytoken",
        "canary",
        "portscan",
        "normal",
    ] = "all"


class CustomProbeIn(BaseModel):
    method: Literal["GET", "POST", "HEAD", "OPTIONS", "PUT", "TRACE"] = "GET"
    target: str = Field(default="/", min_length=1, max_length=1000)
    user_agent: str = Field(default="HoneyGrid-Lab/1.0", max_length=160)
    body: str = Field(default="", max_length=2000)


def _send_custom_local_probe(method: str, target: str, user_agent: str, body: str, port: int) -> dict:
    import socket

    safe_target = target.strip().replace("\r", "").replace("\n", "")
    if not safe_target.startswith("/"):
        safe_target = "/" + safe_target
    safe_ua = user_agent.replace("\r", "").replace("\n", "") or "HoneyGrid-Lab/1.0"
    body_bytes = body.encode("utf-8", errors="replace")

    lines = [
        f"{method} {safe_target} HTTP/1.1",
        "Host: localhost",
        f"User-Agent: {safe_ua}",
    ]
    if body_bytes:
        lines.append("Content-Type: application/x-www-form-urlencoded")
        lines.append(f"Content-Length: {len(body_bytes)}")
    raw_req = ("\r\n".join(lines) + "\r\n\r\n").encode("ascii", errors="replace") + body_bytes

    with socket.create_connection(("127.0.0.1", port), timeout=3) as sock:
        sock.sendall(raw_req)
        sock.settimeout(2)
        chunks: list[bytes] = []
        while True:
            try:
                part = sock.recv(4096)
                if not part:
                    break
                chunks.append(part)
                if sum(len(c) for c in chunks) >= 16384:
                    break
            except OSError:
                break
    raw_resp = b"".join(chunks).decode("utf-8", errors="replace")
    head, _, resp_body = raw_resp.partition("\r\n\r\n")
    head_lines = head.split("\r\n") if head else []
    status_line = head_lines[0] if head_lines else ""
    return {
        "method": method,
        "target": safe_target,
        "status_line": status_line,
        "response_headers": head_lines[1:12],
        "response_body": resp_body[:1000],
    }


async def _collect_status(db: AsyncSession | None = None) -> dict:
    from backend.main import (
        _connection_monitor,
        _engine_config,
        _honeypot_server,
        detection_engine,
        engine_adapter,
    )
    from backend.services.ws_manager import ws_manager

    db_status = "error"
    db_total_events = 0
    try:
        from backend.database.connection import AsyncSessionLocal, engine as db_engine
        from sqlalchemy import text

        async with db_engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        db_status = "ok"
        if db is not None:
            db_total_events = await EventRepository.count_total(db)
        else:
            async with AsyncSessionLocal() as session:
                db_total_events = await EventRepository.count_total(session)
    except Exception:
        db_status = "error"

    engine_running = bool(getattr(detection_engine, "running", False))
    embedded_running = bool(_honeypot_server and _honeypot_server.running)
    external = None if embedded_running else read_external_runtime_status()

    if embedded_running:
        honeypot_running = True
        honeypot_host = settings.HONEYPOT_HOST
        honeypot_port = settings.HONEYPOT_PORT
        decoy_monitor_running = bool(_connection_monitor is not None and _connection_monitor.running)
        active_decoy_ports = _connection_monitor.active_ports if _connection_monitor is not None else list(DECOY_PORTS)
        queue_depth = engine_adapter.queue_depth
        queue_capacity = engine_adapter.queue_capacity
        processed_events = max(engine_adapter.processed_events, db_total_events)
        dropped_events = engine_adapter.dropped_events
        processing_errors = engine_adapter.processing_errors
        last_processed_event = engine_adapter.last_processed_event
        uptime_seconds = engine_adapter.uptime_seconds
    elif external is not None:
        honeypot_running = True
        honeypot_host = str(external.get("honeypot_host") or settings.HONEYPOT_HOST)
        honeypot_port = int(external.get("honeypot_port") or settings.HONEYPOT_PORT)
        decoy_monitor_running = bool(external.get("decoy_monitor_running", False))
        active_decoy_ports = external.get("decoy_ports") or list(DECOY_PORTS)
        queue_depth = int(external.get("queue_depth", 0))
        queue_capacity = int(external.get("queue_capacity", engine_adapter.queue_capacity))
        processed_events = max(int(external.get("processed_events", 0)), db_total_events)
        dropped_events = int(external.get("dropped_events", 0))
        processing_errors = int(external.get("processing_errors", 0))
        last_processed_event = external.get("last_processed_event")
        uptime_seconds = float(external.get("uptime_seconds", engine_adapter.uptime_seconds))
    else:
        honeypot_running = False
        honeypot_host = settings.HONEYPOT_HOST
        honeypot_port = settings.HONEYPOT_PORT
        decoy_monitor_running = False
        active_decoy_ports = list(DECOY_PORTS)
        queue_depth = engine_adapter.queue_depth
        queue_capacity = engine_adapter.queue_capacity
        processed_events = max(engine_adapter.processed_events, db_total_events)
        dropped_events = engine_adapter.dropped_events
        processing_errors = engine_adapter.processing_errors
        last_processed_event = engine_adapter.last_processed_event
        uptime_seconds = engine_adapter.uptime_seconds

    return {
        "backend_status": "healthy",
        "engine_running": engine_running and honeypot_running,
        "honeypot_running": honeypot_running,
        "honeypot_host": honeypot_host,
        "open_entry_mode": "Public / LAN (0.0.0.0)" if honeypot_host == "0.0.0.0" else "Localhost Lab (127.0.0.1)",
        "decoy_ports_enabled": bool(settings.ENABLE_DECOY_PORTS),
        "decoy_monitor_running": decoy_monitor_running,
        "decoy_ports": active_decoy_ports,
        "database_status": db_status,
        "queue_depth": queue_depth,
        "queue_capacity": queue_capacity,
        "processed_events": processed_events,
        "dropped_events": dropped_events,
        "processing_errors": processing_errors,
        "last_processed_event": last_processed_event,
        "ws_connections": ws_manager.connection_count,
        "uptime_seconds": uptime_seconds,
        "honeypot_port": honeypot_port,
        "engine_limits": {
            "max_body_bytes": _engine_config.max_body_bytes,
            "max_header_bytes": _engine_config.max_header_bytes,
            "max_header_count": _engine_config.max_header_count,
            "max_url_length": _engine_config.max_url_length,
            "max_decode_rounds": _engine_config.max_decode_rounds,
            "endpoint_enum_distinct_paths": _engine_config.endpoint_enum_distinct_paths,
            "brute_force_attempts": _engine_config.brute_force_attempts,
            "port_scan_distinct_ports": _engine_config.port_scan_distinct_ports,
            "max_tracked_sources": _engine_config.max_tracked_sources,
        },
    }


@router.get("/api/system/status", tags=["System"])
async def system_status(_auth=Depends(require_auth)):
    return await _collect_status()


@router.get("/api/system/metrics", tags=["System"])
async def system_metrics(_auth=Depends(require_auth)):
    status = await _collect_status()
    status["queue_utilization"] = (
        round(status["queue_depth"] / status["queue_capacity"], 4)
        if status["queue_capacity"]
        else 0
    )
    return status


@router.get("/api/system/audit", tags=["System"])
async def system_audit_log(
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    rows = await SourceRepository.list_audit_logs(db, limit=limit)
    return {
        "entries": [
            {
                "id": r.id,
                "timestamp": r.timestamp,
                "actor": r.actor,
                "action": r.action,
                "detail": r.detail,
                "source_ip": r.source_ip,
            }
            for r in rows
        ],
        "total": len(rows),
    }


@router.post("/api/system/simulate", tags=["System"])
async def simulate_local_scenario(
    payload: SimulateIn,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require_auth),
):
    """Run a predefined harmless probe scenario against 127.0.0.1 only."""
    from scripts.simulate_attacks import run_scenario

    try:
        summary = await asyncio.to_thread(
            run_scenario,
            "127.0.0.1",
            settings.HONEYPOT_PORT,
            payload.scenario,
            delay=0.02,
        )
    except OSError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Local honeypot listener on 127.0.0.1:{settings.HONEYPOT_PORT} is not reachable ({exc}).",
        ) from exc

    await SourceRepository.write_audit(
        db,
        actor=str(actor),
        action="lab_simulation_run",
        detail=(
            f"scenario={payload.scenario} http={summary['requests_sent']} "
            f"decoy_ports={summary['decoy_ports_connected']}/{summary['decoy_ports_probed']}"
        ),
        source_ip="127.0.0.1",
    )
    return summary


@router.post("/api/system/probe-custom", tags=["System"])
async def run_custom_local_probe(
    payload: CustomProbeIn,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require_auth),
):
    """Send a single custom HTTP probe exclusively to 127.0.0.1:HONEYPOT_PORT and return decoy reply."""
    try:
        res = await asyncio.to_thread(
            _send_custom_local_probe,
            payload.method,
            payload.target,
            payload.user_agent,
            payload.body,
            settings.HONEYPOT_PORT,
        )
    except OSError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Local honeypot listener on 127.0.0.1:{settings.HONEYPOT_PORT} is not reachable ({exc}).",
        ) from exc

    await SourceRepository.write_audit(
        db,
        actor=str(actor),
        action="custom_local_probe",
        detail=f"{res['method']} {res['target'][:120]} -> {res['status_line']}",
        source_ip="127.0.0.1",
    )
    return res
