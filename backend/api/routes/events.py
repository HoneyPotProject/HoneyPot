# GET /api/events, GET /api/events/{event_id}, export, annotations.

import csv
import io
import json
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.dependencies import get_db, require_auth
from backend.database.models import AnalystAnnotationModel
from backend.database.repository import EventRepository, SourceRepository
from backend.schemas.event import AnnotationIn

router = APIRouter()

ALLOWED_STATUSES = {"new", "under_review", "reviewed", "false_positive"}


def _decode_event(row) -> dict:
    annotations = getattr(row, "annotations", None) or []
    inv_status = annotations[-1].status if annotations else "new"
    return {
        "event_id": row.event_id,
        "source_ip": row.source_ip,
        "timestamp": row.timestamp,
        "attack_category": row.attack_category,
        "severity": row.severity,
        "confidence": row.confidence,
        "detector_names": json.loads(row.detector_names or "[]"),
        "detection_reasons": json.loads(row.detection_reasons or "[]"),
        "evidence": json.loads(row.evidence or "{}"),
        "target": row.target,
        "method": row.method,
        "path": row.path,
        "request_id": row.request_id,
        "metadata": json.loads(row.metadata_json or "{}"),
        "investigation_status": inv_status,
    }


@router.get("/api/events", tags=["Events"])
async def list_events(
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    source_ip: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    attack_category: Optional[str] = Query(None),
    start_time: Optional[datetime] = Query(None),
    end_time: Optional[datetime] = Query(None),
    search: Optional[str] = Query(None),
    sort_by: str = Query("timestamp"),
    sort_dir: str = Query("desc"),
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    rows, total = await EventRepository.list_events(
        db,
        page=page,
        page_size=page_size,
        source_ip=source_ip,
        severity=severity,
        attack_category=attack_category,
        start_time=start_time,
        end_time=end_time,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
    )
    total_pages = (total + page_size - 1) // page_size if total > 0 else 0
    return {
        "events": [_decode_event(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


@router.get("/api/events/export", tags=["Events"])
async def export_events(
    source_ip: Optional[str] = Query(None),
    severity: Optional[str] = Query(None),
    attack_category: Optional[str] = Query(None),
    start_time: Optional[datetime] = Query(None),
    end_time: Optional[datetime] = Query(None),
    search: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    rows, _total = await EventRepository.list_events(
        db,
        page=1,
        page_size=200,
        source_ip=source_ip,
        severity=severity,
        attack_category=attack_category,
        start_time=start_time,
        end_time=end_time,
        search=search,
    )
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "event_id",
            "timestamp",
            "source_ip",
            "attack_category",
            "severity",
            "confidence",
            "method",
            "path",
            "reasons",
        ]
    )
    for row in rows:
        writer.writerow(
            [
                row.event_id,
                row.timestamp,
                row.source_ip,
                row.attack_category,
                row.severity,
                row.confidence,
                row.method,
                row.path,
                row.detection_reasons,
            ]
        )
    buffer.seek(0)
    await SourceRepository.write_audit(
        db,
        actor=str(_auth),
        action="events_exported",
        detail=f"Exported {len(rows)} event(s) to CSV",
    )
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=events.csv"},
    )


@router.get("/api/events/{event_id}", tags=["Events"])
async def get_event(
    event_id: str,
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    row = await EventRepository.get_by_event_id(db, event_id)
    if not row:
        raise HTTPException(status_code=404, detail="Event not found")
    payload = _decode_event(row)
    related = await EventRepository.related_events(db, row.source_ip, row.event_id)
    payload["related_events"] = [
        {
            "event_id": r.event_id,
            "timestamp": r.timestamp,
            "attack_category": r.attack_category,
            "severity": r.severity,
            "path": r.path,
        }
        for r in related
    ]
    annotations = [
        {
            "id": a.id,
            "status": a.status,
            "notes": a.notes,
            "analyst_id": a.analyst_id,
            "created_at": a.created_at,
            "updated_at": a.updated_at,
        }
        for a in (row.annotations or [])
    ]
    payload["annotations"] = annotations
    payload["investigation_status"] = annotations[-1]["status"] if annotations else "new"
    return payload


@router.get("/api/events/{event_id}/report", tags=["Events"])
async def export_event_report(
    event_id: str,
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    """Generate a Markdown incident summary report for one event."""
    from engine.rules.mitre import get_mitre_info

    row = await EventRepository.get_by_event_id(db, event_id)
    if not row:
        raise HTTPException(status_code=404, detail="Event not found")
    data = _decode_event(row)
    meta = data.get("metadata", {})
    mitre = meta.get("mitre") or get_mitre_info(data["attack_category"])
    lines = [
        f"# HoneyGrid Security Incident Report — {data['event_id']}",
        "",
        "## Overview",
        f"- **Timestamp (UTC):** {data['timestamp']}",
        f"- **Observed Source IP (not identity):** {data['source_ip']} ({meta.get('ip_scope', 'unknown')})",
        f"- **Primary Category:** {data['attack_category']}",
        f"- **Severity:** {data['severity']} (Confidence: {round(data['confidence'] * 100)}%)",
        f"- **Risk Score / Grade:** {meta.get('risk_score', '—')}/100 ({meta.get('risk_grade', '—')})",
        f"- **Kill-Chain Stage:** {meta.get('kill_chain_stage', 'Reconnaissance')}",
        f"- **Client Fingerprint:** {meta.get('client_class', 'Unknown')} · {meta.get('actor_fingerprint', '—')} ({meta.get('user_agent', '') or 'none'})",
        f"- **VPN / Proxy Signals:** Likelihood={meta.get('vpn_proxy_likelihood', 'LOW')} · Indicators={', '.join(meta.get('vpn_masking_indicators') or []) or 'none'}",
        f"- **MITRE ATT&CK:** {mitre['technique_id']} — {mitre['technique_name']} ({mitre['tactic']})",
        f"- **Request / Service:** `{data['method']} {data['path']}` (TCP src port: `{meta.get('source_port', '—')}`)",
        f"- **Decoy Response / Service:** HTTP {meta.get('decoy_status_code', '—')} / `{meta.get('decoy_service', meta.get('decoy_lure', 'n/a'))}`",
        "",
        "## Detection Reasons",
        *[f"- {r}" for r in data.get("detection_reasons", [])],
        "",
        "## Redacted Evidence & Decoded Forensics",
        "```json",
        json.dumps(
            {
                "evidence": data.get("evidence", {}),
                "payload_sha256": meta.get("payload_sha256", ""),
                "obfuscation_techniques": meta.get("obfuscation_techniques", []),
                "ioc_tags": meta.get("ioc_tags", []),
                "client_banner": meta.get("client_banner", ""),
                "decoded_path": meta.get("decoded_path", ""),
                "decoded_query": meta.get("decoded_query", {}),
                "body_preview": meta.get("body_preview", ""),
                "decoded_body_preview": meta.get("decoded_body_preview", ""),
                "behavior_score": meta.get("behavior_score"),
                "automation_score": meta.get("automation_score"),
            },
            indent=2,
        ),
        "```",
    ]
    md = "\n".join(lines)
    return StreamingResponse(
        iter([md]),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename=incident-{event_id[:12]}.md"},
    )


@router.post("/api/events/{event_id}/annotation", tags=["Events"])
async def add_annotation(
    event_id: str,
    body: AnnotationIn,
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    event = await EventRepository.get_by_event_id(db, event_id)
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    if body.status not in ALLOWED_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid investigation status")

    annotation = AnalystAnnotationModel(
        event_id=event_id,
        analyst_id=body.analyst_id,
        status=body.status,
        notes=body.notes,
    )
    db.add(annotation)
    await db.flush()
    return {"status": "created", "annotation_id": annotation.id}
