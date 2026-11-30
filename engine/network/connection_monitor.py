"""Listen on decoy TCP ports and log connections without serving content."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from types import MappingProxyType
from uuid import uuid4

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.events.event_processor import EventProcessor
from engine.network.port_scan_detector import PortScanDetector

logger = logging.getLogger(__name__)
DEFAULT_DECOY_PORTS = (2222, 2121, 3307, 8081)
_DEFAULT_CONFIG = EngineConfig()


class ConnectionMonitor:
    def __init__(
        self,
        host: str,
        processor: EventProcessor,
        ports: tuple[int, ...] = DEFAULT_DECOY_PORTS,
        detector: PortScanDetector | None = None,
        config: EngineConfig = _DEFAULT_CONFIG,
    ) -> None:
        self.host = host
        self.ports = ports
        self._processor = processor
        self._detector = detector or PortScanDetector(config)
        self._servers: list[asyncio.AbstractServer] = []
        self.running = False

    async def start(self) -> None:
        for port in self.ports:
            server = await asyncio.start_server(
                lambda reader, writer, p=port: self._on_connect(reader, writer, p),
                self.host,
                port,
            )
            self._servers.append(server)
            logger.info("Decoy port listener on %s:%s", self.host, port)
        self.running = True

    async def stop(self) -> None:
        self.running = False
        for server in self._servers:
            server.close()
            await server.wait_closed()
        self._servers.clear()

    async def _on_connect(
        self,
        reader: asyncio.StreamReader,
        writer: asyncio.StreamWriter,
        port: int,
    ) -> None:
        peer = writer.get_extra_info("peername")
        source_ip = str(peer[0]) if peer else "0.0.0.0"
        try:
            results = self._detector.observe(source_ip, port)
            if results:
                context = RequestContext(
                    source_ip=source_ip,
                    method="CONNECT",
                    path=f"tcp:{port}",
                    query_params=MappingProxyType({}),
                    headers=MappingProxyType({}),
                    body="",
                    timestamp=datetime.now(timezone.utc),
                    request_id=str(uuid4()),
                )
                await self._processor.process(context, results)
        except Exception:
            logger.exception("Decoy connection handling failed on port %s", port)
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass
