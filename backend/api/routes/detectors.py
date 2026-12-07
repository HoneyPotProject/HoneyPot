# GET /api/detectors, PATCH /api/detectors/{name} — registered detectors and runtime toggles.

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from backend.api.dependencies import get_db, require_auth
from backend.database.repository import SourceRepository

router = APIRouter()


class DetectorToggleIn(BaseModel):
    enabled: bool


def _serialize_detector(d) -> dict:
    is_stateful = hasattr(d, "_history") or hasattr(d, "_port_attempts")
    rules = getattr(d, "rules", None)
    details: dict = {}
    rule_count = len(rules) if rules is not None else 0

    if d.name == "directory_enumeration":
        from engine.rules.signatures import PATH_RULES

        rule_count = len(PATH_RULES)
    elif d.name == "suspicious_request":
        rule_count = 4
    elif d.name == "port_scan":
        from backend.config import settings

        cfg = getattr(d, "config", None)
        rule_count = len(settings.decoy_ports_list)
        details = {
            "distinct_ports_threshold": getattr(cfg, "port_scan_distinct_ports", 5),
            "window_seconds": getattr(cfg, "port_scan_window_seconds", 30),
            "decoy_ports": settings.decoy_ports_list,
            "decoy_ports_enabled": settings.ENABLE_DECOY_PORTS,
        }
    elif rules is not None:
        details = {"rules": [r.name for r in rules]}

    return {
        "name": d.name,
        "category": (d.category.value if hasattr(d.category, "value") else str(d.category)),
        "description": getattr(d, "description", ""),
        "enabled": d.enabled,
        "detection_count": d.detection_count,
        "version": getattr(d, "version", "1.0"),
        "mode": "stateful" if is_stateful else "stateless",
        "rule_count": rule_count,
        "details": details,
    }


@router.get("/api/detectors", tags=["Detectors"])
async def list_detectors(_auth=Depends(require_auth)):
    """List all registered detectors with their status and detection counts."""
    try:
        from backend.main import detection_engine

        detectors = [_serialize_detector(d) for d in detection_engine.detectors]
    except Exception:
        detectors = []

    return {"detectors": detectors, "total": len(detectors)}


@router.get("/api/detectors/{detector_name}", tags=["Detectors"])
async def get_detector(detector_name: str, _auth=Depends(require_auth)):
    """Get info on one specific detector by name."""
    try:
        from backend.main import detection_engine

        detector = detection_engine.get_detector(detector_name)
        if detector is not None:
            return _serialize_detector(detector)
    except Exception:
        pass
    raise HTTPException(status_code=404, detail="Detector not found")


@router.patch("/api/detectors/{detector_name}", tags=["Detectors"])
async def toggle_detector(
    detector_name: str,
    payload: DetectorToggleIn,
    request: Request,
    db: AsyncSession = Depends(get_db),
    actor: str = Depends(require_auth),
):
    """Enable or disable a registered detector at runtime."""
    from backend.main import detection_engine

    detector = detection_engine.get_detector(detector_name)
    if detector is None:
        raise HTTPException(status_code=404, detail="Detector not found")

    detector.enabled = payload.enabled
    await SourceRepository.write_audit(
        db,
        actor=actor,
        action="detector_toggled",
        detail=f"{detector_name} enabled={payload.enabled}",
        source_ip=request.client.host if request.client else None,
    )
    return _serialize_detector(detector)
