"""Interactive multi-protocol HoneyPort listeners with banner emulation, TLS SNI parsing, and live port sync."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
import hashlib
import logging
import re

from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.events.event_processor import EventProcessor
from engine.network.port_scan_detector import PortScanDetector
from engine.rules.mitre import get_mitre_info

logger = logging.getLogger(__name__)

_SECRET_LINE_RE = re.compile(
    r"^(?:PASS|AUTH|Authorization:|Proxy-Authorization:|pwd=)\s*.*$",
    re.I | re.M,
)

DEFAULT_HONEYPORT_DEFAULTS: tuple[tuple[int, str, str, str], ...] = (
    (2121, "ftp-decoy", "ftp", "220 ProFTPD 1.3.8 Server (HoneyGrid Intranet Staging)\r\n"),
    (2222, "ssh-decoy", "ssh", "SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6\r\n"),
    (2323, "telnet-decoy", "telnet", "HoneyGrid Edge Router v4.2\r\nlogin: "),
    (3307, "mysql-decoy", "mysql", "\x3a\x00\x00\x00\x0a5.7.44-decoy-log\x00\x01\x00\x00\x00honeypot\x00\xff\xf7\x21\x02\x00"),
    (6380, "redis-decoy", "redis", ""),
    (8081, "proxy-decoy", "proxy", ""),
    (8443, "tls-alt-decoy", "tls", ""),
    (9201, "elastic-decoy", "elastic", ""),
)

_PRESET_MAP: dict[int, tuple[str, str, str]] = {
    port: (svc, preset, banner) for port, svc, preset, banner in DEFAULT_HONEYPORT_DEFAULTS
}

DEFAULT_HONEYPORT_SPECS: list[dict] = [
    {
        "port": port,
        "service_name": svc,
        "protocol_preset": preset,
        "banner": banner,
        "tarpit_ms": 0,
        "enabled": True,
    }
    for port, svc, preset, banner in DEFAULT_HONEYPORT_DEFAULTS
]

PRESET_DEFAULT_BANNERS: dict[str, str] = {
    "ftp": "220 ProFTPD 1.3.8 Server (HoneyGrid Intranet Staging)\r\n",
    "ssh": "SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6\r\n",
    "telnet": "HoneyGrid Edge Router v4.2\r\nlogin: ",
    "mysql": "",
    "redis": "",
    "proxy": "",
    "tls": "",
    "elastic": "",
    "custom": "HoneyGrid Decoy Service Ready\r\n",
}


@dataclass(frozen=True)
class HoneyPortSpec:
    port: int
    service_name: str
    protocol_preset: str = "custom"
    banner: str = ""
    tarpit_ms: int = 0
    enabled: bool = True

    def resolved_banner_bytes(self) -> bytes:
        text = self.banner
        if not text:
            if self.protocol_preset == "mysql":
                return b"\x3a\x00\x00\x00\x0a5.7.44-decoy-log\x00\x01\x00\x00\x00honeypot\x00\xff\xf7\x21\x02\x00"
            text = PRESET_DEFAULT_BANNERS.get(self.protocol_preset, "")
        return text.encode("latin-1", errors="replace")


def default_spec_for_port(port: int) -> HoneyPortSpec:
    svc, preset, banner = _PRESET_MAP.get(port, (f"decoy-tcp-{port}", "custom", ""))
    return HoneyPortSpec(port=port, service_name=svc, protocol_preset=preset, banner=banner)


def extract_tls_sni(raw: bytes) -> str:
    """Safely parse TLS ClientHello SNI hostname from raw bytes without crypto."""
    if len(raw) < 44 or raw[0] != 0x16 or raw[5] != 0x01:
        return ""
    try:
        idx = 43  # Skip 5-byte TLS record + 4-byte handshake + 2 ver + 32 random
        if idx >= len(raw):
            return ""
        sid_len = raw[idx]
        idx += 1 + sid_len
        if idx + 2 > len(raw):
            return ""
        cipher_len = int.from_bytes(raw[idx : idx + 2], "big")
        idx += 2 + cipher_len
        if idx + 1 > len(raw):
            return ""
        comp_len = raw[idx]
        idx += 1 + comp_len
        if idx + 2 > len(raw):
            return ""
        ext_end = min(len(raw), idx + 2 + int.from_bytes(raw[idx : idx + 2], "big"))
        idx += 2
        while idx + 4 <= ext_end:
            ext_type = int.from_bytes(raw[idx : idx + 2], "big")
            ext_len = int.from_bytes(raw[idx + 2 : idx + 4], "big")
            idx += 4
            if ext_type == 0x0000 and idx + 5 <= ext_end and idx + ext_len <= ext_end:
                # Server Name list -> type 0x00 + 2-byte length
                if raw[idx + 2] == 0x00:
                    name_len = int.from_bytes(raw[idx + 3 : idx + 5], "big")
                    name_bytes = raw[idx + 5 : idx + 5 + name_len]
                    return name_bytes.decode("ascii", errors="replace")[:120]
            idx += ext_len
    except Exception:
        return ""
    return ""


def _scrub_probe_bytes(raw: bytes) -> tuple[str, str, str, str]:
    """Return (client_banner, safe_preview, protocol_hint, tls_sni) without retaining secrets."""
    if not raw:
        return "", "", "tcp-connect", ""
    if raw[:2] == b"\x16\x03":
        sni = extract_tls_sni(raw)
        banner = f"TLS-ClientHello (SNI={sni})" if sni else "TLS-ClientHello"
        preview = f"<TLS ClientHello {len(raw)}B" + (f" sni={sni}>" if sni else ">")
        return banner, preview, "tls-handshake", sni

    text = raw[:512].decode("latin-1", errors="replace").replace("\x00", ".")
    scrubbed = _SECRET_LINE_RE.sub("[CREDENTIAL_LINE_REDACTED]", text)
    first_line = scrubbed.splitlines()[0].strip()[:120] if scrubbed.splitlines() else ""
    if first_line.startswith("SSH-"):
        proto = "ssh-banner"
    elif "HTTP/" in first_line:
        proto = "http-raw"
    elif first_line.startswith("*") or first_line.upper().startswith(("PING", "INFO", "CONFIG", "AUTH", "SLAVEOF")):
        proto = "redis-resp"
    else:
        proto = "tcp-payload"
    preview = " ".join(scrubbed.split())[:220]
    return first_line, preview, proto, ""


def _extract_protocol_details(preset: str, probe_bytes: bytes) -> tuple[str, list[str]]:
    """Safely extract attempted username (no passwords) and protocol commands from probe."""
    if not probe_bytes:
        return "", []
    text = probe_bytes[:512].decode("latin-1", errors="replace")
    commands: list[str] = []
    attempted_user = ""

    for line in text.splitlines():
        clean = line.strip()
        if not clean:
            continue
        upper = clean.upper()
        if preset == "ftp" and upper.startswith("USER "):
            attempted_user = clean[5:].strip()[:64]
            commands.append("USER")
        elif preset == "ftp":
            commands.append(upper.split(" ", 1)[0][:24])
        elif preset == "telnet":
            if not attempted_user and not upper.startswith("PASS"):
                attempted_user = clean[:64]
            commands.append("LOGIN_PROMPT")
        elif preset == "redis":
            if clean.startswith("*"):
                continue
            if clean.startswith("$"):
                continue
            token = upper.split(" ", 1)[0][:24]
            if token not in ("PASS",):
                commands.append(token)
        elif upper.split(" ", 1)[0] in ("CONNECT", "GET", "POST", "HEAD", "PING", "INFO"):
            commands.append(upper.split(" ", 1)[0])

    # Cap and deduplicate
    seen: list[str] = []
    for cmd in commands:
        if cmd not in seen and len(seen) < 6:
            seen.append(cmd)
    return attempted_user, seen


async def _handle_protocol_interaction(
    spec: HoneyPortSpec,
    reader: asyncio.StreamReader,
    writer: asyncio.StreamWriter,
) -> bytes:
    """Perform safe non-executing multi-turn decoy banner/protocol interaction."""
    chunks: list[bytes] = []
    banner_bytes = spec.resolved_banner_bytes()
    if banner_bytes:
        writer.write(banner_bytes)
        await writer.drain()

    try:
        first = await asyncio.wait_for(reader.read(512), timeout=0.45)
    except TimeoutError:
        first = b""

    if not first:
        return b""
    chunks.append(first)

    # Interactive second-turn simulation for FTP, Telnet, Redis, Proxy, Elastic
    upper = first.decode("latin-1", errors="replace").strip().upper()
    reply = b""
    expect_followup = False

    if spec.protocol_preset == "ftp":
        if upper.startswith("USER "):
            reply = b"331 Password required for decoy user.\r\n"
            expect_followup = True
        elif upper.startswith("SYST"):
            reply = b"215 UNIX Type: L8\r\n"
        elif upper.startswith(("FEAT", "PWD", "LIST")):
            reply = b"530 Please login with USER and PASS.\r\n"
    elif spec.protocol_preset == "telnet":
        reply = b"Password: "
        expect_followup = True
    elif spec.protocol_preset == "redis":
        if "PING" in upper:
            reply = b"+PONG\r\n"
        elif "INFO" in upper:
            bulk = b"# Server\r\nredis_version:7.2.4-decoy\r\nos:Linux\r\n"
            reply = f"${len(bulk)}\r\n".encode("ascii") + bulk + b"\r\n"
        elif any(cmd in upper for cmd in ("CONFIG", "SLAVEOF", "REPLICAOF", "MODULE", "FLUSHALL", "EVAL")):
            reply = b"-ERR unknown command or operation not permitted in staging\r\n"
        elif "AUTH" in upper:
            reply = b"-WRONGPASS invalid username-password pair or decoy user.\r\n"
        else:
            reply = b"-NOAUTH Authentication required.\r\n"
    elif spec.protocol_preset == "proxy":
        reply = (
            b'HTTP/1.1 407 Proxy Authentication Required\r\n'
            b'Proxy-Authenticate: Basic realm="Internal Edge Proxy"\r\n'
            b"Content-Length: 0\r\nConnection: close\r\n\r\n"
        )
    elif spec.protocol_preset == "elastic":
        body = (
            b'{"name":"honeygrid-node-01","cluster_name":"staging-decoy",'
            b'"version":{"number":"8.11.0"},"tagline":"You Know, for Search"}'
        )
        reply = (
            b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\n"
            + f"Content-Length: {len(body)}\r\nConnection: close\r\n\r\n".encode("ascii")
            + body
        )
    elif spec.protocol_preset == "mysql":
        err = b"Access denied for user 'root'@'localhost' (using password: YES)"
        reply = bytes([len(err) + 9, 0, 0, 2, 0xFF, 0x15, 0x04]) + b"#28000" + err

    if reply:
        writer.write(reply)
        await writer.drain()

    if expect_followup:
        try:
            second = await asyncio.wait_for(reader.read(256), timeout=0.25)
            if second:
                chunks.append(second)
                if spec.protocol_preset == "ftp":
                    writer.write(b"530 Login incorrect.\r\n")
                    await writer.drain()
                elif spec.protocol_preset == "telnet":
                    writer.write(b"\r\nLogin incorrect\r\n")
                    await writer.drain()
        except TimeoutError:
            pass

    return b"".join(chunks)[:512]


class ConnectionMonitor:
    """Opens dynamic interactive decoy TCP HoneyPorts and captures non-executed attacker probes."""

    def __init__(
        self,
        ports: list[int] | tuple[int, ...] = (),
        detector: PortScanDetector | None = None,
        host: str = "127.0.0.1",
        processor: EventProcessor | None = None,
        port_specs: list[HoneyPortSpec] | None = None,
    ) -> None:
        if port_specs is not None:
            self._specs: dict[int, HoneyPortSpec] = {s.port: s for s in port_specs if s.enabled}
        else:
            self._specs = {int(p): default_spec_for_port(int(p)) for p in ports}
        self._detector = detector or PortScanDetector()
        self._host = host
        self._processor = processor
        self._servers: dict[int, asyncio.Server] = {}
        self.detection_count: int = 0
        self.service_probes: dict[int, int] = {}
        self.last_telemetry: dict[int, dict] = {}

    @property
    def running(self) -> bool:
        return len(self._servers) > 0

    @property
    def active_ports(self) -> list[int]:
        return sorted(self._servers.keys())

    @property
    def port_states(self) -> list[dict]:
        all_ports = sorted(set(self._specs.keys()) | set(self._servers.keys()))
        out: list[dict] = []
        for port in all_ports:
            spec = self._specs.get(port) or default_spec_for_port(port)
            last = self.last_telemetry.get(port, {})
            out.append(
                {
                    "port": port,
                    "service_name": spec.service_name,
                    "protocol_preset": spec.protocol_preset,
                    "banner": spec.banner,
                    "tarpit_ms": spec.tarpit_ms,
                    "enabled": spec.enabled,
                    "listening": port in self._servers,
                    "probe_count": self.service_probes.get(port, 0),
                    "last_client_banner": last.get("client_banner", ""),
                    "last_sni": last.get("tls_sni", ""),
                }
            )
        return out

    async def _start_single_port(self, spec: HoneyPortSpec) -> bool:
        port = spec.port
        if port in self._servers:
            self._specs[port] = spec
            return True

        async def _accept(
            reader: asyncio.StreamReader,
            writer: asyncio.StreamWriter,
            p: int = port,
        ) -> None:
            active_spec = self._specs.get(p, spec)
            peer = writer.get_extra_info("peername")
            ip = peer[0] if peer else "127.0.0.1"
            src_port = peer[1] if isinstance(peer, tuple) and len(peer) > 1 else None
            self.service_probes[p] = self.service_probes.get(p, 0) + 1

            tarpit_ms = max(0, min(int(active_spec.tarpit_ms), 1500))
            if tarpit_ms > 0:
                await asyncio.sleep(tarpit_ms / 1000.0)

            probe_bytes = b""
            try:
                probe_bytes = await _handle_protocol_interaction(active_spec, reader, writer)
            except OSError:
                pass

            client_banner, probe_preview, proto_hint, tls_sni = _scrub_probe_bytes(probe_bytes)
            attempted_user, probe_commands = _extract_protocol_details(
                active_spec.protocol_preset, probe_bytes
            )
            probe_sha = hashlib.sha256(probe_bytes).hexdigest()[:16] if probe_bytes else ""
            banner_sent = (
                active_spec.resolved_banner_bytes()[:80].decode("latin-1", errors="replace").strip()
            )

            self.last_telemetry[p] = {
                "client_banner": client_banner,
                "tls_sni": tls_sni,
                "protocol_hint": proto_hint,
            }

            is_dangerous_cmd = any(
                c in ("CONFIG", "SLAVEOF", "REPLICAOF", "MODULE", "FLUSHALL", "EVAL")
                for c in probe_commands
            )
            risk_score = 82 if (tls_sni or is_dangerous_cmd) else (68 if probe_bytes else 46)
            risk_grade = "HIGH" if risk_score >= 65 else "ELEVATED"
            stage = "Credential Access" if attempted_user else ("Exploit Probe" if probe_bytes else "Reconnaissance")

            meta = {
                "decoy_port": p,
                "decoy_service": active_spec.service_name,
                "protocol_preset": active_spec.protocol_preset,
                "source_port": src_port,
                "banner_sent": banner_sent,
                "client_banner": client_banner,
                "tls_sni": tls_sni,
                "attempted_username": attempted_user,
                "probe_commands": probe_commands,
                "protocol_hint": proto_hint,
                "probe_size_bytes": len(probe_bytes),
                "probe_preview": probe_preview,
                "payload_sha256": probe_sha,
                "tarpit_applied_ms": tarpit_ms,
                "decoy_lure": active_spec.service_name,
                "kill_chain_stage": stage,
                "risk_score": risk_score,
                "risk_grade": risk_grade,
                "mitre": get_mitre_info(AttackCategory.PORT_SCAN),
            }

            result = self._detector.record_connection(ip, p)
            if result is not None:
                self.detection_count += 1
                if self._processor is not None:
                    try:
                        await self._processor.process_network_result(ip, result, port=p, metadata=meta)
                    except Exception:
                        logger.exception("Failed to emit port-scan event for %s:%d", ip, p)
            elif probe_bytes and self._processor is not None:
                self.detection_count += 1
                svc_result = DetectionResult(
                    detector="port_scan",
                    category=AttackCategory.PORT_SCAN,
                    severity=Severity.HIGH if is_dangerous_cmd else Severity.MEDIUM,
                    confidence=0.86 if is_dangerous_cmd else 0.82,
                    reason=(
                        f"Interactive {active_spec.protocol_preset.upper()} probe on "
                        f"{active_spec.service_name} (:{p})"
                    ),
                    evidence=f"service={active_spec.service_name}; banner={client_banner or proto_hint}"[:200],
                )
                try:
                    await self._processor.process_network_result(ip, svc_result, port=p, metadata=meta)
                except Exception:
                    logger.exception("Failed to emit HoneyPort event for %s:%d", ip, p)

            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass

        try:
            srv = await asyncio.start_server(_accept, self._host, port)
        except OSError as exc:
            logger.warning("Could not bind HoneyPort %s:%d (%s)", self._host, port, exc)
            return False

        self._specs[port] = spec
        self._servers[port] = srv
        logger.info("HoneyPort (%s / %s) listening on %s:%d", spec.service_name, spec.protocol_preset, self._host, port)
        return True

    async def add_port(self, spec: HoneyPortSpec) -> bool:
        return await self._start_single_port(spec)

    async def remove_port(self, port: int) -> bool:
        self._specs.pop(port, None)
        srv = self._servers.pop(port, None)
        if srv is not None:
            srv.close()
            try:
                await srv.wait_closed()
            except OSError:
                pass
            return True
        return False

    async def sync_specs(self, specs: list[HoneyPortSpec]) -> dict[str, int]:
        """Reconcile active listeners cleanly against desired HoneyPortSpec list."""
        desired = {s.port: s for s in specs if s.enabled}
        removed = 0
        added = 0
        for p in list(self._servers.keys()):
            if p not in desired:
                if await self.remove_port(p):
                    removed += 1
        for p, spec in desired.items():
            if p in self._servers:
                self._specs[p] = spec
            elif await self._start_single_port(spec):
                added += 1
        return {"added": added, "removed": removed, "active": len(self._servers)}

    async def start(self) -> None:
        for spec in list(self._specs.values()):
            if spec.enabled:
                await self._start_single_port(spec)

    async def stop(self) -> None:
        for srv in list(self._servers.values()):
            srv.close()
            try:
                await srv.wait_closed()
            except OSError:
                pass
        self._servers.clear()
