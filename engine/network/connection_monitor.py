"""Decoy TCP port listeners for detecting network reconnaissance and port scanning."""

from __future__ import annotations

import asyncio
import logging

from engine.events.event_processor import EventProcessor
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
    ) -> None:
        self.ports = ports or [2222, 2121, 3307, 8081]
        self.host = host
        self.detector = port_scan_detector
        self.processor = processor
        self._servers: list[asyncio.Server] = []
        self._running: bool = False

    @property
    def running(self) -> bool:
        return self._running

    async def _handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter, port: int) -> None:
        peer = writer.get_extra_info("peername")
        source_ip = peer[0] if peer else "unknown"

        logger.info("Decoy connection received on port %d from %s", port, source_ip)
        if self.detector:
            self.detector.record_connection(source_ip, port)

        try:
            # Let attacker connect, wait briefly, then close
            await asyncio.sleep(0.1)
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass

    async def start(self) -> None:
        if self._running:
            return

        for port in self.ports:
            try:
                server = await asyncio.start_server(
                    lambda r, w, p=port: self._handle_client(r, w, p),
                    self.host,
                    port,
                )
                self._servers.append(server)
                logger.info("Decoy listener bound on port %d", port)
            except Exception:
                logger.warning("Could not bind decoy port %d (permission or port in use)", port)

        self._running = True

    async def stop(self) -> None:
        if not self._running:
            return

        self._running = False
        for s in self._servers:
            s.close()
            try:
                await s.wait_closed()
            except Exception:
                pass
        self._servers.clear()
        logger.info("Connection monitor stopped")
