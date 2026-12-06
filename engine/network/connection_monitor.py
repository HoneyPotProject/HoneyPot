"""Interactive decoy TCP protocol listeners that emit service banners and safely log client probes."""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re

from engine.core.detection import AttackCategory, DetectionResult, Severity
from engine.events.event_processor import EventProcessor
from engine.network.port_scan_detector import PortScanDetector
from engine.rules.mitre import get_mitre_info

logger = logging.getLogger(__name__)

_SECRET_LINE_RE = re.compile(r"^(?:PASS|AUTH|Authorization:|Proxy-Authorization:)\s+.*$", re.I | re.M)

_DECOY_SERVICES: dict[int, tuple[str, bytes]] = {
    2121: ("ftp-decoy", b"220 ProFTPD 1.3.8 Server (HoneyGrid Intranet Staging)\r\n"),
    2222: ("ssh-decoy", b"SSH-2.0-OpenSSH_8.9p1 Ubuntu-3ubuntu0.6\r\n"),
    3307: ("mysql-decoy", b"\x3a\x00\x00\x00\x0a5.7.44-decoy-log\x00\x01\x00\x00\x00honeypot\x00\xff\xf7\x21\x02\x00"),
    8081: ("proxy-decoy", b""),
    8443: ("tls-alt-decoy", b""),
}


def _scrub_probe_bytes(raw: bytes) -> tuple[str, str, str]:
    """Return (client_banner, safe_preview, protocol_hint) without retaining secrets."""
    if not raw:
        return "", "", "tcp-connect"
    if raw[:2] == b"\x16\x03":
        return "TLS-ClientHello", f"<TLS ClientHello {len(raw)} bytes>", "tls-handshake"

    text = raw[:512].decode("latin-1", errors="replace").replace("\x00", ".")
    scrubbed = _SECRET_LINE_RE.sub("[CREDENTIAL_LINE_REDACTED]", text)
    first_line = scrubbed.splitlines()[0].strip()[:120] if scrubbed.splitlines() else ""
    proto = "ssh-banner" if first_line.startswith("SSH-") else ("http-raw" if "HTTP/" in first_line else "tcp-payload")
    preview = " ".join(scrubbed.split())[:220]
    return first_line, preview, proto


class ConnectionMonitor:
    """Opens interactive decoy TCP ports, serves service banners, captures probes safely, and emits telemetry."""

    def __init__(
        self,
        ports: list[int] | tuple[int, ...],
        detector: PortScanDetector | None = None,
        host: str = "127.0.0.1",
        processor: EventProcessor | None = None,
    ) -> None:
        self._ports = list(ports)
        self._detector = detector or PortScanDetector()
        self._host = host
        self._processor = processor
        self._servers: list[asyncio.Server] = []
        self.detection_count: int = 0
        self.service_probes: dict[int, int] = {}

    @property
    def running(self) -> bool:
        return len(self._servers) > 0

    async def start(self) -> None:
        for port in self._ports:
            async def _accept(
                reader: asyncio.StreamReader,
                writer: asyncio.StreamWriter,
                p: int = port,
            ) -> None:
                peer = writer.get_extra_info("peername")
                ip = peer[0] if peer else "127.0.0.1"
                src_port = peer[1] if isinstance(peer, tuple) and len(peer) > 1 else None
                service_name, banner = _DECOY_SERVICES.get(p, (f"decoy-tcp-{p}", b""))
                self.service_probes[p] = self.service_probes.get(p, 0) + 1

                probe_bytes = b""
                try:
                    if banner:
                        writer.write(banner)
                        await writer.drain()
                    try:
                        probe_bytes = await asyncio.wait_for(reader.read(512), timeout=0.3)
                    except TimeoutError:
                        probe_bytes = b""

                    if p == 2121 and probe_bytes.upper().startswith(b"USER "):
                        writer.write(b"331 Password required for decoy user.\r\n")
                        await writer.drain()
                    elif p == 8081 and probe_bytes:
                        writer.write(
                            b'HTTP/1.1 407 Proxy Authentication Required\r\n'
                            b'Proxy-Authenticate: Basic realm="Internal Edge Proxy"\r\n'
                            b"Content-Length: 0\r\nConnection: close\r\n\r\n"
                        )
                        await writer.drain()
                except OSError:
                    pass

                client_banner, probe_preview, proto_hint = _scrub_probe_bytes(probe_bytes)
                probe_sha = hashlib.sha256(probe_bytes).hexdigest()[:16] if probe_bytes else ""

                meta = {
                    "decoy_port": p,
                    "decoy_service": service_name,
                    "source_port": src_port,
                    "banner_sent": banner[:80].decode("latin-1", errors="replace").strip() if banner else "",
                    "client_banner": client_banner,
                    "protocol_hint": proto_hint,
                    "probe_size_bytes": len(probe_bytes),
                    "probe_preview": probe_preview,
                    "payload_sha256": probe_sha,
                    "decoy_lure": service_name,
                    "kill_chain_stage": "Reconnaissance" if not probe_bytes else "Exploit Probe",
                    "risk_score": 68 if probe_bytes else 46,
                    "risk_grade": "HIGH" if probe_bytes else "ELEVATED",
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
                    # Single-port interactive protocol probe (e.g. SSH/FTP/Proxy interaction)
                    self.detection_count += 1
                    svc_result = DetectionResult(
                        detector="port_scan",
                        category=AttackCategory.PORT_SCAN,
                        severity=Severity.MEDIUM,
                        confidence=0.82,
                        reason=f"Interactive TCP probe against {service_name} on decoy port {p}",
                        evidence=f"service={service_name}; banner={client_banner or proto_hint}"[:200],
                    )
                    try:
                        await self._processor.process_network_result(ip, svc_result, port=p, metadata=meta)
                    except Exception:
                        logger.exception("Failed to emit service probe event for %s:%d", ip, p)

                writer.close()
                try:
                    await writer.wait_closed()
                except OSError:
                    pass

            srv = await asyncio.start_server(_accept, self._host, port)
            self._servers.append(srv)
            logger.info("Interactive decoy port monitor (%s) listening on %s:%d", _DECOY_SERVICES.get(port, (f"tcp-{port}",))[0], self._host, port)

    async def stop(self) -> None:
        for srv in self._servers:
            srv.close()
            await srv.wait_closed()
        self._servers.clear()
