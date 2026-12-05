"""Asyncio decoy TCP port listeners that log connection metadata and close immediately."""

import asyncio
import logging

from engine.events.event_processor import EventProcessor
from engine.network.port_scan_detector import PortScanDetector

logger = logging.getLogger(__name__)


class ConnectionMonitor:
    """Opens decoy TCP ports, records connections to PortScanDetector, and closes them."""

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
                result = self._detector.record_connection(ip, p)
                if result is not None:
                    self.detection_count += 1
                if result is not None and self._processor is not None:
                    try:
                        await self._processor.process_network_result(ip, result, port=p)
                    except Exception:
                        logger.exception("Failed to emit port-scan event for %s:%d", ip, p)
                writer.close()
                try:
                    await writer.wait_closed()
                except OSError:
                    pass

            srv = await asyncio.start_server(_accept, self._host, port)
            self._servers.append(srv)
            logger.info("Decoy port monitor listening on %s:%d", self._host, port)

    async def stop(self) -> None:
        for srv in self._servers:
            srv.close()
            await srv.wait_closed()
        self._servers.clear()
