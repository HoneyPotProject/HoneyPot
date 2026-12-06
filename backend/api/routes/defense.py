# Active defense policy, IP quarantine evaluation, IOC bundle, and firewall blocklist generation.

from __future__ import annotations

import ipaddress
import json
from typing import Literal

from fastapi import APIRouter, Depends, Query
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.dependencies import get_db, require_auth
from backend.database.repository import EventRepository, SourceRepository

router = APIRouter()


class QuarantinePolicyIn(BaseModel):
    min_risk_score: int = Field(default=70, ge=20, le=100)
    min_total_events: int = Field(default=3, ge=1, le=500)
    include_loopback: bool = False
    dry_run: bool = False


def _is_loopback_ip(ip_str: str) -> bool:
    try:
        return ipaddress.ip_address(ip_str).is_loopback
    except ValueError:
        return False


def _severity_risk_fallback(sev_counts: dict[str, int]) -> int:
    if sev_counts.get("critical", 0) > 0:
        return 85
    if sev_counts.get("high", 0) > 0:
        return 68
    if sev_counts.get("medium", 0) > 0:
        return 45
    return 20


@router.get("/api/defense/overview", tags=["Defense"])
async def get_defense_overview(
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    """Return active watchlist/quarantine entries and risk-scored source candidates."""
    sources, _ = await SourceRepository.list_sources(db, page=1, page_size=100)
    ips = [s.source_ip for s in sources]
    meta_map = await SourceRepository.latest_metadata_by_ips(db, ips)
    flag_map = await SourceRepository.get_ip_flags(db, ips)

    entries: list[dict] = []
    quarantined_count = 0
    high_risk_count = 0

    for row in sources:
        meta = meta_map.get(row.source_ip, {})
        flag_info = flag_map.get(row.source_ip, {})
        flag = flag_info.get("flag", "none")
        sev_counts = json.loads(row.severity_counts or "{}")
        risk = meta.get("risk_score")
        if risk is None:
            risk = _severity_risk_fallback(sev_counts)
        if flag == "quarantined":
            quarantined_count += 1
        elif flag == "high_risk":
            high_risk_count += 1

        entries.append(
            {
                "source_ip": row.source_ip,
                "is_loopback": _is_loopback_ip(row.source_ip),
                "total_events": row.total_events,
                "last_category": row.last_category,
                "risk_score": int(risk),
                "risk_grade": meta.get("risk_grade") or ("CRITICAL" if risk >= 85 else ("HIGH" if risk >= 65 else "ELEVATED")),
                "kill_chain_stage": meta.get("kill_chain_stage") or "Reconnaissance",
                "behavior_score": meta.get("behavior_score"),
                "client_tool_hint": meta.get("client_tool_hint", ""),
                "actor_fingerprint": meta.get("actor_fingerprint", ""),
                "vpn_likelihood": meta.get("vpn_proxy_likelihood", "LOW"),
                "watchlist_flag": flag,
                "watchlist_note": flag_info.get("note", ""),
                "last_seen": row.last_seen,
            }
        )

    entries.sort(key=lambda x: (x["watchlist_flag"] == "quarantined", x["risk_score"], x["total_events"]), reverse=True)
    return {
        "total_observed_sources": len(entries),
        "quarantined_count": quarantined_count,
        "high_risk_count": high_risk_count,
        "entries": entries,
    }


@router.post("/api/defense/quarantine-evaluate", tags=["Defense"])
async def evaluate_quarantine_policy(
    policy: QuarantinePolicyIn,
    db: AsyncSession = Depends(get_db),
    actor=Depends(require_auth),
):
    """Evaluate observed sources against automated SOAR quarantine thresholds."""
    sources, _ = await SourceRepository.list_sources(db, page=1, page_size=150)
    ips = [s.source_ip for s in sources]
    meta_map = await SourceRepository.latest_metadata_by_ips(db, ips)
    flag_map = await SourceRepository.get_ip_flags(db, ips)

    matched: list[dict] = []
    updated = 0
    for row in sources:
        flag = flag_map.get(row.source_ip, {}).get("flag", "none")
        if flag == "trusted":
            continue
        is_lb = _is_loopback_ip(row.source_ip)
        if is_lb and not policy.include_loopback:
            continue
        meta = meta_map.get(row.source_ip, {})
        sev_counts = json.loads(row.severity_counts or "{}")
        risk = int(meta.get("risk_score") if meta.get("risk_score") is not None else _severity_risk_fallback(sev_counts))
        if risk >= policy.min_risk_score and row.total_events >= policy.min_total_events:
            matched.append({"source_ip": row.source_ip, "risk_score": risk, "total_events": row.total_events})
            if not policy.dry_run and flag != "quarantined":
                await SourceRepository.write_audit(
                    db,
                    actor=str(actor),
                    action="ip_flag_updated",
                    detail=json.dumps(
                        {
                            "flag": "quarantined",
                            "note": f"Auto-policy: risk={risk}, events={row.total_events}",
                        }
                    ),
                    source_ip=row.source_ip,
                )
                updated += 1

    if not policy.dry_run:
        await SourceRepository.write_audit(
            db,
            actor=str(actor),
            action="quarantine_policy_run",
            detail=f"threshold={policy.min_risk_score}, min_events={policy.min_total_events}, matched={len(matched)}, quarantined={updated}",
        )

    return {
        "dry_run": policy.dry_run,
        "matched_count": len(matched),
        "quarantined_new": updated,
        "matched": matched,
    }


@router.get("/api/defense/firewall-export", tags=["Defense"])
async def export_firewall_rules(
    fmt: Literal["iptables", "nftables", "nginx", "json"] = Query("iptables"),
    include_high_risk: bool = Query(True),
    db: AsyncSession = Depends(get_db),
    actor=Depends(require_auth),
):
    """Generate defensive perimeter blocklists for explicitly quarantined / high-risk IPs (read-only export)."""
    flag_map = await SourceRepository.get_ip_flags(db)
    target_flags = {"quarantined", "high_risk"} if include_high_risk else {"quarantined"}
    blocked = sorted(
        ip
        for ip, info in flag_map.items()
        if info.get("flag") in target_flags and not _is_loopback_ip(ip)
    )

    await SourceRepository.write_audit(
        db,
        actor=str(actor),
        action="firewall_rules_exported",
        detail=f"format={fmt}, count={len(blocked)}",
    )

    if fmt == "json":
        return {"format": fmt, "count": len(blocked), "ips": blocked}

    if fmt == "iptables":
        lines = [f"# HoneyGrid SOAR Defensive Blocklist (iptables) — {len(blocked)} IP(s)"]
        lines.extend(f"iptables -A INPUT -s {ip} -j DROP" for ip in blocked)
    elif fmt == "nftables":
        lines = [f"# HoneyGrid SOAR Defensive Blocklist (nftables) — {len(blocked)} IP(s)"]
        if blocked:
            lines.append("add element inet filter honeygrid_blocked { " + ", ".join(blocked) + " }")
    else:
        lines = [f"# HoneyGrid nginx deny include — {len(blocked)} IP(s)"]
        lines.extend(f"deny {ip};" for ip in blocked)

    return PlainTextResponse("\n".join(lines) + "\n", media_type="text/plain")


@router.get("/api/defense/iocs", tags=["Defense"])
async def get_ioc_bundle(
    limit: int = Query(300, ge=25, le=1000),
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    """Return deduplicated Threat Intelligence IOCs (IPs, payload SHA-256, paths, UAs, MITRE IDs)."""
    return await EventRepository.export_ioc_bundle(db, limit=limit)
