# GET /api/detectors — lists all registered detectors, rule counts, and live stats.

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.dependencies import get_db, require_auth
from backend.api.routes.system import read_external_runtime_status
from backend.config import settings
from backend.database.repository import EventRepository
from engine.rules.signatures import (
    API_ABUSE_RULES,
    COMMAND_INJECTION_RULES,
    HONEYTOKEN_RULES,
    PATH_RULES,
    PATH_TRAVERSAL_RULES,
    SQLI_RULES,
    SSRF_RULES,
    SSTI_RULES,
    XSS_RULES,
)

router = APIRouter()

_RULE_COUNTS: dict[str, int] = {
    "directory_enumeration": len(PATH_RULES),
    "sql_injection": len(SQLI_RULES),
    "xss": len(XSS_RULES),
    "path_traversal": len(PATH_TRAVERSAL_RULES),
    "command_injection": len(COMMAND_INJECTION_RULES),
    "ssrf_cloud_metadata": len(SSRF_RULES),
    "ssti_template_injection": len(SSTI_RULES),
    "api_auth_bypass": len(API_ABUSE_RULES) + 3,
    "honeytoken_canary": len(HONEYTOKEN_RULES),
}


async def _build_detectors_list(db: AsyncSession | None = None) -> list[dict]:
    detectors: list[dict] = []
    external = read_external_runtime_status()
    external_counts = external.get("detector_counts", {}) if external else {}

    category_counts: dict[str, int] = {}
    if db is not None:
        try:
            category_counts = await EventRepository.count_by_category(db)
        except Exception:
            category_counts = {}

    try:
        from backend.main import _connection_monitor, detection_engine

        for d in detection_engine.detectors:
            cat = d.category.value if hasattr(d.category, "value") else str(d.category)
            hits = max(
                d.detection_count,
                int(external_counts.get(d.name, 0)),
                int(category_counts.get(cat, 0)),
            )
            detectors.append(
                {
                    "name": d.name,
                    "category": cat,
                    "description": getattr(d, "description", ""),
                    "enabled": d.enabled,
                    "detection_count": hits,
                    "rule_count": _RULE_COUNTS.get(d.name, 0),
                    "version": getattr(d, "version", "1.0"),
                }
            )
        port_hits = _connection_monitor.detection_count if _connection_monitor is not None else 0
    except Exception:
        port_hits = 0

    port_hits = max(
        port_hits,
        int(external_counts.get("port_scan", 0)),
        int(category_counts.get("port_scan", 0)),
    )
    detectors.append(
        {
            "name": "port_scan",
            "category": "port_scan",
            "description": "Flags a source IP touching many distinct decoy TCP ports in a window",
            "enabled": bool(settings.ENABLE_DECOY_PORTS),
            "detection_count": port_hits,
            "rule_count": 1,
            "version": "1.0",
        }
    )
    return detectors


@router.get("/api/detectors", tags=["Detectors"])
async def list_detectors(
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    """List all registered detectors (HTTP + network port scan) with their stats."""
    detectors = await _build_detectors_list(db)
    return {"detectors": detectors, "total": len(detectors)}


@router.get("/api/detectors/{detector_name}", tags=["Detectors"])
async def get_detector(
    detector_name: str,
    db: AsyncSession = Depends(get_db),
    _auth=Depends(require_auth),
):
    """Get info on one specific detector by name."""
    for item in await _build_detectors_list(db):
        if item["name"] == detector_name:
            return item
    raise HTTPException(status_code=404, detail="Detector not found")
