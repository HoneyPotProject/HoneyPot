"""Kill-chain stage classification and composite threat scoring for honeypot events."""

from __future__ import annotations

from engine.core.detection import AttackCategory, DetectionResult, Severity

_SEVERITY_WEIGHTS: dict[Severity, int] = {
    Severity.INFO: 6,
    Severity.LOW: 16,
    Severity.MEDIUM: 32,
    Severity.HIGH: 48,
    Severity.CRITICAL: 62,
}

_KILL_CHAIN_ORDER: dict[str, int] = {
    "Reconnaissance": 1,
    "Exploit Probe": 2,
    "Credential Access": 3,
    "Cloud & Pivot": 4,
    "Execution": 5,
    "Canary Triggered": 6,
}


def classify_kill_chain_stage(
    results: list[DetectionResult],
    *,
    trap_cookie_reused: bool = False,
    decoy_lure: str = "",
) -> str:
    """Assign the highest observed kill-chain phase based strictly on observed signals."""
    if trap_cookie_reused:
        return "Canary Triggered"

    best_stage = "Reconnaissance"
    best_rank = 1

    def _promote(stage: str) -> None:
        nonlocal best_stage, best_rank
        rank = _KILL_CHAIN_ORDER.get(stage, 1)
        if rank > best_rank:
            best_rank = rank
            best_stage = stage

    if decoy_lure in ("aws_credentials_canary", "aws_imds_canary", "honeytoken_users_json"):
        _promote("Canary Triggered")

    for r in results:
        if r.detector == "honeytoken_canary":
            _promote("Canary Triggered")
        elif r.detector in ("command_injection", "ssti_template_injection") or r.category == AttackCategory.COMMAND_INJECTION:
            _promote("Execution")
        elif r.detector == "ssrf_cloud_metadata" or r.category == AttackCategory.PATH_TRAVERSAL:
            _promote("Cloud & Pivot")
        elif r.detector in ("brute_force", "api_auth_bypass") or r.category == AttackCategory.BRUTE_FORCE:
            _promote("Credential Access")
        elif r.category in (AttackCategory.SQL_INJECTION, AttackCategory.XSS):
            _promote("Exploit Probe")
        else:
            _promote("Reconnaissance")

    return best_stage


def assess_threat_intel(
    results: list[DetectionResult],
    *,
    behavior_score: int,
    automation_score: float,
    obfuscation_techniques: list[str],
    trap_cookie_reused: bool = False,
    decoy_lure: str = "",
    ip_rotation_detected: bool = False,
    vpn_likelihood: str = "LOW",
    header_leaked_ips: list[str] | None = None,
) -> dict:
    """Compute composite 0-100 risk score, grade, kill-chain stage, and defensive IOC tags."""
    max_sev_weight = max((_SEVERITY_WEIGHTS.get(r.severity, 12) for r in results), default=8)
    distinct_detectors = len({r.detector for r in results})
    multi_vector_bonus = max(0, distinct_detectors - 1) * 10
    obf_bonus = min(len(obfuscation_techniques) * 5, 15)
    behavior_contrib = round(min(max(behavior_score, 0), 100) * 0.2)
    auto_contrib = round(min(max(automation_score, 0.0), 1.0) * 10)
    canary_bonus = 18 if (trap_cookie_reused or any(r.detector == "honeytoken_canary" for r in results)) else 0
    vpn_bonus = (12 if ip_rotation_detected else 0) + (5 if vpn_likelihood == "HIGH" else 0)

    risk_score = min(
        100,
        max_sev_weight + multi_vector_bonus + obf_bonus + behavior_contrib + auto_contrib + canary_bonus + vpn_bonus,
    )
    if risk_score >= 85:
        risk_grade = "CRITICAL"
    elif risk_score >= 65:
        risk_grade = "HIGH"
    elif risk_score >= 40:
        risk_grade = "ELEVATED"
    else:
        risk_grade = "GUARDED"

    stage = classify_kill_chain_stage(
        results,
        trap_cookie_reused=trap_cookie_reused,
        decoy_lure=decoy_lure,
    )

    ioc_tags: list[str] = []
    if distinct_detectors >= 2:
        ioc_tags.append(f"multi_vector:{distinct_detectors}")
    if obfuscation_techniques:
        ioc_tags.append("evasion_encoding")
    if trap_cookie_reused:
        ioc_tags.append("trap_cookie_replay")
    if ip_rotation_detected:
        ioc_tags.append("vpn_ip_rotation")
    if vpn_likelihood in ("HIGH", "MEDIUM"):
        ioc_tags.append(f"proxy_mask:{vpn_likelihood.lower()}")
    if header_leaked_ips:
        ioc_tags.append("internal_ip_leak")
    if any(r.detector == "honeytoken_canary" for r in results):
        ioc_tags.append("canary_bait_touched")
    if any(r.detector == "ssrf_cloud_metadata" for r in results):
        ioc_tags.append("cloud_ssrf_probe")
    if any(r.detector == "ssti_template_injection" for r in results):
        ioc_tags.append("ssti_jndi_rce")
    if any(r.detector == "api_auth_bypass" for r in results):
        ioc_tags.append("api_privilege_bypass")

    return {
        "risk_score": risk_score,
        "risk_grade": risk_grade,
        "kill_chain_stage": stage,
        "multi_vector_count": distinct_detectors,
        "ioc_tags": ioc_tags,
    }
