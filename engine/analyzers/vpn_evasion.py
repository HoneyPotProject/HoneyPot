"""VPN, Proxy, Tor indicator heuristics and IP-independent actor correlation."""

from __future__ import annotations

import hashlib
import ipaddress
import time
from collections import deque

from engine.core.config import EngineConfig
from engine.core.context import RequestContext

_PROXY_HEADERS = (
    "x-forwarded-for",
    "x-real-ip",
    "forwarded",
    "true-client-ip",
    "cf-connecting-ip",
    "x-originating-ip",
    "x-client-ip",
    "via",
)

_VPN_PROXY_TOKENS = (
    "squid",
    "privoxy",
    "varnish",
    "tor",
    "onion",
    "vpn",
    "wireguard",
    "openvpn",
    "mullvad",
    "nord",
    "proton",
    "cloudflare",
    "fastly",
    "proxy",
    "relay",
)


def _extract_ips_from_header(val: str) -> list[str]:
    ips: list[str] = []
    for raw_part in val.replace(";", ",").split(","):
        token = raw_part.strip().strip('"').strip("'")
        if token.lower().startswith("for="):
            token = token[4:].strip().strip('"').strip("'")
        if token.startswith("[") and "]" in token:
            token = token[1 : token.index("]")]
        elif token.count(":") == 1 and "." in token:
            token = token.split(":", 1)[0]
        try:
            addr = str(ipaddress.ip_address(token))
            if addr not in ips:
                ips.append(addr)
        except ValueError:
            continue
    return ips


class CrossIpCorrelator:
    """Tracks non-IP fingerprints and decoy trap cookies across rotating source IPs."""

    def __init__(self, config: EngineConfig | None = None, window_seconds: int = 3600) -> None:
        cfg = config or EngineConfig()
        self._max_entries = cfg.max_tracked_sources
        self._window = window_seconds
        self._fp_ips: dict[str, deque[tuple[float, str]]] = {}
        self._cookie_ips: dict[str, deque[tuple[float, str]]] = {}

    def record(
        self,
        *,
        source_ip: str,
        actor_fingerprint: str,
        trap_cookie_id: str = "",
        now: float | None = None,
    ) -> dict:
        ts = now if now is not None else time.time()
        cutoff = ts - self._window
        linked: set[str] = set()
        fp_rotated = False
        cookie_rotated = False

        def _track(store: dict[str, deque[tuple[float, str]]], key: str) -> set[str]:
            if not key:
                return set()
            if key not in store and len(store) >= self._max_entries:
                oldest = next(iter(store))
                del store[oldest]
            q = store.setdefault(key, deque(maxlen=64))
            while q and q[0][0] < cutoff:
                q.popleft()
            observed = {ip for _, ip in q}
            q.append((ts, source_ip))
            observed.add(source_ip)
            return observed

        fp_ips = _track(self._fp_ips, actor_fingerprint)
        if len(fp_ips) > 1:
            fp_rotated = True
            linked.update(fp_ips)

        if trap_cookie_id:
            ck_ips = _track(self._cookie_ips, trap_cookie_id)
            if len(ck_ips) > 1:
                cookie_rotated = True
                linked.update(ck_ips)

        return {
            "ip_rotation_detected": fp_rotated or cookie_rotated,
            "fp_rotated": fp_rotated,
            "cookie_rotated": cookie_rotated,
            "linked_ips": sorted(linked)[:12],
        }


def compute_actor_fingerprint(
    context: RequestContext,
    *,
    header_order: list[str],
    http_version: str,
    client_tool_hint: str,
) -> str:
    """Build an IP-independent SHA-256 actor stack signature from non-secret HTTP client traits."""
    ua = context.headers.get("user-agent", "")[:160]
    accept_lang = context.headers.get("accept-language", "")[:60]
    accept_enc = context.headers.get("accept-encoding", "")[:60]
    accept = context.headers.get("accept", "")[:80]
    sec_ua = context.headers.get("sec-ch-ua", "")[:80]
    material = "|".join(
        [
            http_version,
            ua,
            client_tool_hint,
            ",".join(header_order[:16]),
            accept,
            accept_lang,
            accept_enc,
            sec_ua,
        ]
    )
    digest = hashlib.sha256(material.encode("utf-8", errors="replace")).hexdigest()[:12]
    return f"fp:{digest}"


def analyze_vpn_and_proxy(
    context: RequestContext,
    *,
    raw_headers: dict[str, str],
    header_order: list[str],
    http_version: str,
    client_tool_hint: str,
    correlator: CrossIpCorrelator | None = None,
) -> dict:
    """Assess VPN/proxy masking signals, header IP leaks, and cross-IP rotation correlation."""
    claimed_ips: list[str] = []
    private_leaks: list[str] = []
    indicators: list[str] = []

    for hname in _PROXY_HEADERS:
        val = raw_headers.get(hname, "")
        if not val:
            continue
        if "proxy_headers_present" not in indicators:
            indicators.append("proxy_headers_present")
        parsed = _extract_ips_from_header(val)
        for ip in parsed:
            if ip not in claimed_ips:
                claimed_ips.append(ip)
            addr_obj = ipaddress.ip_address(ip)
            if addr_obj.is_private and ip != context.source_ip and ip not in private_leaks:
                private_leaks.append(ip)

    if len(claimed_ips) >= 2:
        indicators.append("multi_hop_proxy_chain")
    if private_leaks:
        indicators.append("private_ip_leak_in_header")
    if any(ip != context.source_ip for ip in claimed_ips):
        indicators.append("forwarded_ip_differs_from_peer")

    via_val = raw_headers.get("via", "")[:120]
    ua_val = raw_headers.get("user-agent", "")
    token_haystack = f"{via_val} {raw_headers.get('forwarded', '')} {ua_val}".lower()
    matched_tokens = [tok for tok in _VPN_PROXY_TOKENS if tok in token_haystack]
    if matched_tokens:
        indicators.append("vpn_or_proxy_banner_token")

    # Sanitized short ID of decoy trap cookie (never stores raw cookie value)
    raw_cookie = raw_headers.get("cookie", "")
    trap_cookie_id = ""
    if "hp_decoy_sid=" in raw_cookie:
        part = raw_cookie.split("hp_decoy_sid=", 1)[1].split(";", 1)[0].strip()
        if part:
            trap_cookie_id = "ck:" + hashlib.sha256(part.encode("utf-8")).hexdigest()[:10]

    actor_fp = compute_actor_fingerprint(
        context,
        header_order=header_order,
        http_version=http_version,
        client_tool_hint=client_tool_hint,
    )

    corr = (
        correlator.record(
            source_ip=context.source_ip,
            actor_fingerprint=actor_fp,
            trap_cookie_id=trap_cookie_id,
            now=context.timestamp.timestamp(),
        )
        if correlator is not None
        else {"ip_rotation_detected": False, "fp_rotated": False, "cookie_rotated": False, "linked_ips": []}
    )
    if corr["cookie_rotated"]:
        indicators.append("trap_cookie_ip_rotation")
    elif corr["fp_rotated"]:
        indicators.append("fingerprint_ip_rotation")

    score = len(indicators) + (2 if corr["ip_rotation_detected"] else 0) + (1 if private_leaks else 0)
    if score >= 3:
        likelihood = "HIGH"
    elif score >= 1:
        likelihood = "MEDIUM"
    else:
        likelihood = "LOW"

    return {
        "actor_fingerprint": actor_fp,
        "trap_cookie_id": trap_cookie_id,
        "vpn_proxy_likelihood": likelihood,
        "vpn_masking_indicators": indicators,
        "header_leaked_ips": private_leaks,
        "header_claimed_ips": claimed_ips[:10],
        "proxy_via_banner": via_val,
        "ip_rotation_detected": corr["ip_rotation_detected"],
        "linked_ips": corr["linked_ips"],
    }
