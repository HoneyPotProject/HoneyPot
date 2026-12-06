"""Strict HTTP/1.1 request parser -> collector -> engine -> analyzers -> processor -> simulator."""

import html
import time

from engine.analyzers.automation import AutomationAnalyzer
from engine.analyzers.behavior import BehaviorAnalyzer
from engine.analyzers.client_profiler import profile_client
from engine.analyzers.session_analyzer import SessionAnalyzer
from engine.analyzers.threat_intel import assess_threat_intel
from engine.analyzers.vpn_evasion import CrossIpCorrelator, analyze_vpn_and_proxy
from engine.collectors.request_collector import build_context
from engine.core.config import EngineConfig
from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.core.engine import DetectionEngine
from engine.core.normalizer import normalize
from engine.events.event_processor import EventProcessor
from engine.network.ip_utils import is_loopback, is_private
from engine.rules.mitre import get_mitre_info_for_detector
from engine.server.response_simulator import ResponseSimulator

_SEVERITY_RANK = {
    Severity.INFO: 0,
    Severity.LOW: 1,
    Severity.MEDIUM: 2,
    Severity.HIGH: 3,
    Severity.CRITICAL: 4,
}

_DEFAULT_CONFIG = EngineConfig()


def _parse_raw_http(raw: bytes, config: EngineConfig) -> tuple[str, str, dict[str, str], bytes]:
    head, _, body = raw.partition(b"\r\n\r\n")
    lines = head.split(b"\r\n")
    request_line = lines[0].decode("latin-1", errors="replace").strip() if lines else ""
    parts = request_line.split(" ")
    method = parts[0] if len(parts) >= 1 and parts[0] else "GET"
    target = parts[1] if len(parts) >= 2 and parts[1] else "/"

    headers: dict[str, str] = {}
    for line in lines[1 : config.max_header_count + 1]:
        if b":" not in line:
            continue
        k, v = line.split(b":", 1)
        headers[k.decode("latin-1", errors="replace").strip().lower()] = v.decode(
            "latin-1", errors="replace"
        ).strip()

    return method, target, headers, body[: config.max_body_bytes]


def _extract_http_version(raw: bytes) -> str:
    head, _, _ = raw.partition(b"\r\n")
    parts = head.decode("latin-1", errors="replace").strip().split(" ")
    return parts[2][:20] if len(parts) >= 3 else "HTTP/0.9"


class RequestHandler:
    """Handles a single raw HTTP request safely end-to-end."""

    def __init__(
        self,
        engine: DetectionEngine,
        processor: EventProcessor,
        simulator: ResponseSimulator | None = None,
        config: EngineConfig | None = None,
        behavior_analyzer: BehaviorAnalyzer | None = None,
        automation_analyzer: AutomationAnalyzer | None = None,
        session_analyzer: SessionAnalyzer | None = None,
    ) -> None:
        self._engine = engine
        self._processor = processor
        self._simulator = simulator or ResponseSimulator()
        self._config = config or _DEFAULT_CONFIG
        self._behavior_analyzer = behavior_analyzer or BehaviorAnalyzer(self._config)
        self._automation_analyzer = automation_analyzer or AutomationAnalyzer(self._config)
        self._session_analyzer = session_analyzer or SessionAnalyzer(self._config)
        self._vpn_correlator = CrossIpCorrelator(self._config)

    async def handle(self, raw: bytes, source_ip: str, *, source_port: int | None = None) -> bytes:
        started = time.perf_counter()
        method, target, headers, body = _parse_raw_http(raw, self._config)
        http_version = _extract_http_version(raw)
        ctx = build_context(
            source_ip=source_ip,
            method=method,
            target=target,
            headers=headers,
            body=body,
            config=self._config,
        )
        results = self._engine.analyze(ctx)
        behavior_score = self._behavior_analyzer.record(ctx, results)
        automation_score = self._automation_analyzer.score(ctx)
        session = self._session_analyzer.record(ctx.source_ip, ctx.timestamp.timestamp())
        sim_response = self._simulator.build_response(ctx.method, ctx.path)
        client_meta = profile_client(ctx, raw_target=target, automation_score=automation_score)
        vpn_meta = analyze_vpn_and_proxy(
            ctx,
            raw_headers=headers,
            header_order=client_meta.get("header_order") or [],
            http_version=http_version,
            client_tool_hint=client_meta.get("client_tool_hint") or "",
            correlator=self._vpn_correlator,
        )
        if vpn_meta.get("ip_rotation_detected"):
            results.append(
                DetectionResult(
                    detector="vpn_evasion_correlator",
                    category=AttackCategory.SUSPICIOUS_REQUEST,
                    severity=Severity.HIGH,
                    confidence=0.88,
                    reason=(
                        "Actor fingerprint or trap cookie rotated across "
                        f"{len(vpn_meta.get('linked_ips') or [])} distinct source IP(s)"
                    ),
                    evidence=(
                        f"fp={vpn_meta.get('actor_fingerprint')}; "
                        f"linked={','.join((vpn_meta.get('linked_ips') or [])[:5])}"
                    ),
                )
            )
        elapsed_ms = round((time.perf_counter() - started) * 1000, 2)
        ip_scope = (
            "loopback"
            if is_loopback(ctx.source_ip)
            else ("private" if is_private(ctx.source_ip) else "public")
        )
        primary = (
            max(results, key=lambda r: (_SEVERITY_RANK[r.severity], r.confidence))
            if results
            else None
        )
        mitre_list: list[dict[str, str]] = []
        seen_tids: set[str] = set()
        for r in results:
            info = get_mitre_info_for_detector(r.detector, r.category)
            if info["technique_id"] not in seen_tids:
                seen_tids.add(info["technique_id"])
                mitre_list.append(info)

        trap_cookie_reused = "hp_decoy_sid=" in (headers.get("cookie") or "")
        intel = assess_threat_intel(
            results,
            behavior_score=behavior_score,
            automation_score=automation_score,
            obfuscation_techniques=client_meta.get("obfuscation_techniques") or [],
            trap_cookie_reused=trap_cookie_reused,
            decoy_lure=sim_response.lure_name,
            ip_rotation_detected=bool(vpn_meta.get("ip_rotation_detected")),
            vpn_likelihood=str(vpn_meta.get("vpn_proxy_likelihood") or "LOW"),
            header_leaked_ips=vpn_meta.get("header_leaked_ips") or [],
        )

        metadata = {
            "behavior_score": behavior_score,
            "automation_score": automation_score,
            "risk_score": intel["risk_score"],
            "risk_grade": intel["risk_grade"],
            "kill_chain_stage": intel["kill_chain_stage"],
            "multi_vector_count": intel["multi_vector_count"],
            "ioc_tags": intel["ioc_tags"],
            "session_request_count": session.request_count,
            "ip_scope": ip_scope,
            "source_port": source_port,
            "http_version": http_version,
            "raw_request_bytes": len(raw),
            "processing_ms": elapsed_ms,
            "user_agent": ctx.headers.get("user-agent", "")[:200],
            "host": ctx.headers.get("host", "")[:120],
            "referer": ctx.headers.get("referer", "")[:200],
            "header_count": len(ctx.headers),
            "query_param_count": len(ctx.query_params),
            "body_length": len(body),
            "trap_cookie_reused": trap_cookie_reused,
            "decoy_status_code": sim_response.status_code,
            "decoy_lure": sim_response.lure_name,
            "decoded_path": normalize(ctx.path, plus_as_space=False)[:220],
            "decoded_query": {
                k: html.unescape(normalize(v))[:160]
                for k, v in list(ctx.query_params.items())[:15]
            },
            "decoded_body_preview": html.unescape(normalize(ctx.body, plus_as_space=True))[:300],
            "redacted_headers": {k: v[:160] for k, v in list(ctx.headers.items())[:16]},
            "redacted_query_params": {k: v[:160] for k, v in list(ctx.query_params.items())[:20]},
            "body_preview": ctx.body[:300],
            "mitre": get_mitre_info_for_detector(primary.detector, primary.category) if primary else None,
            "mitre_techniques": mitre_list,
            "matched_rules": [
                {
                    "detector": r.detector,
                    "category": r.category.value,
                    "severity": r.severity.value,
                    "confidence": r.confidence,
                    "reason": r.reason,
                    "evidence": r.evidence[:200],
                }
                for r in results
            ],
            **client_meta,
            **vpn_meta,
        }
        await self._processor.process(ctx, results, metadata=metadata)
        return sim_response.to_bytes()
