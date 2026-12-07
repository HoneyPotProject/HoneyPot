"""Decoy TCP port listeners for detecting network reconnaissance and port scanning."""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import UTC, datetime

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.events.event_processor import EventProcessor
from engine.network.ip_utils import normalize_ip
from engine.network.port_scan_detector import PortScanDetector

logger = logging.getLogger(__name__)


class ConnectionMonitor:
    """Binds to multiple decoy ports and records incoming connection attempts."""

    def __init__(
        self,
        ports: list[int] | None = None,
        host: str = "127.0.0.1",
        port_scan_detector: PortScanDetector | None = None,
        processor: EventProcessor | None = None,
        config: EngineConfig | None = None,
    ) -> None:
        self.config = config or EngineConfig()
        self.ports = list(ports) if ports is not None else list(self.config.decoy_ports)
        self.host = host
        self.detector = port_scan_detector
        self.processor = processor
        self._servers: list[asyncio.Server] = []
        self._bound_ports: list[int] = []
        self._connection_count: int = 0
        self._running: bool = False

    @property
    def running(self) -> bool:
        return self._running and any(s.is_serving() for s in self._servers)

    @property
    def bound_ports(self) -> list[int]:
        return list(self._bound_ports)

    @property
    def connection_count(self) -> int:
        return self._connection_count

    async def _handle_client(
        self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter, port: int
    ) -> None:
        peer = writer.get_extra_info("peername")
        sockname = writer.get_extra_info("sockname")
        bound_port = int(sockname[1]) if sockname else int(port)
        raw_ip = peer[0] if peer else "127.0.0.1"
        try:
            source_ip = normalize_ip(str(raw_ip))
        except ValueError:
            source_ip = "127.0.0.1"

        self._connection_count += 1
        preview = ""
        try:
            # Peek briefly for any banner/probe bytes without slowing down connect scans.
            raw_probe = await asyncio.wait_for(reader.read(256), timeout=0.05)
            if raw_probe:
                preview = raw_probe.decode("utf-8", errors="replace").strip()[:200]
        except (asyncio.TimeoutError, OSError):
            pass

        logger.info("Decoy connection received on port %d from %s", bound_port, source_ip)
        if self.detector and getattr(self.detector, "enabled", True):
            results = self.detector.record_and_evaluate(
                source_ip, bound_port, payload_preview=preview
            )
            if results and self.processor:
                ctx = RequestContext(
                    source_ip=source_ip,
                    method="TCP",
                    path=f"tcp://:{bound_port}",
                    query_params={},
                    headers={"x-decoy-port": str(bound_port), "x-protocol": "tcp"},
                    body=preview,
                    timestamp=datetime.now(UTC),
                    request_id=str(uuid.uuid4()),
                )
                try:
                    await self.processor.process(ctx, results)
                except Exception:
                    logger.exception("Failed to process port scan event from %s", source_ip)

        try:
            await asyncio.sleep(0.05)
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass

    async def start(self) -> None:
        if self._running:
            return

        self._bound_ports.clear()
        for port in self.ports:
            try:
                server = await asyncio.start_server(
                    lambda r, w, p=port: self._handle_client(r, w, p),
                    self.host,
                    port,
                )
                actual_port = port
                if server.sockets:
                    actual_port = server.sockets[0].getsockname()[1]
                self._servers.append(server)
                self._bound_ports.append(actual_port)
                logger.info("Decoy listener bound on %s:%d", self.host, actual_port)
            except Exception:
                logger.warning("Could not bind decoy port %d (permission or port in use)", port)

        self._running = bool(self._servers)

    async def stop(self) -> None:
        if not self._running and not self._servers:
            return

        self._running = False
        for s in self._servers:
            s.close()
            try:
                await s.wait_closed()
            except Exception:
                pass
        self._servers.clear()
        self._bound_ports.clear()
        logger.info("Connection monitor stopped")
