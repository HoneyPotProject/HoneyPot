"""Asyncio decoy HTTP listener with connection limits, timeouts, and size caps."""

import asyncio
import logging

from engine.core.config import EngineConfig
from engine.server.request_handler import RequestHandler

logger = logging.getLogger(__name__)
_DEFAULT_CONFIG = EngineConfig()


class HoneypotHTTPServer:
    """Low-interaction asyncio TCP/HTTP decoy server."""

    def __init__(
        self,
        handler: RequestHandler,
        host: str = "127.0.0.1",
        port: int = 8080,
        config: EngineConfig | None = None,
    ) -> None:
        self._handler = handler
        self._host = host
        self._port = port
        self._config = config or _DEFAULT_CONFIG
        self._semaphore = asyncio.Semaphore(self._config.max_connections)
        self._server: asyncio.Server | None = None

    async def _on_connect(
        self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter
    ) -> None:
        async with self._semaphore:
            peer = writer.get_extra_info("peername")
            source_ip = peer[0] if peer else "127.0.0.1"
            source_port = peer[1] if peer and len(peer) > 1 else None
            try:
                max_bytes = self._config.max_header_bytes + self._config.max_body_bytes + 4096
                raw = await asyncio.wait_for(
                    reader.read(max_bytes),
                    timeout=self._config.request_timeout_seconds,
                )
                if raw:
                    response = await self._handler.handle(raw, source_ip, source_port=source_port)
                    writer.write(response)
                    await writer.drain()
            except TimeoutError:
                logger.debug("Read timeout from %s", source_ip)
            except Exception:
                logger.exception("Error handling connection from %s", source_ip)
            finally:
                writer.close()
                try:
                    await writer.wait_closed()
                except OSError:
                    pass

    @property
    def running(self) -> bool:
        """Return True while the asyncio listener socket is active."""
        return self._server is not None and self._server.is_serving()

    async def start(self) -> None:
        self._server = await asyncio.start_server(self._on_connect, self._host, self._port)
        logger.info("Honeypot HTTP listener started on %s:%d", self._host, self._port)

    async def stop(self) -> None:
        if self._server is not None:
            self._server.close()
            await self._server.wait_closed()
            self._server = None
