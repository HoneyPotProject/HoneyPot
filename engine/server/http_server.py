"""Asyncio decoy HTTP listener with connection limits."""

from __future__ import annotations

import asyncio
import logging

from engine.core.config import EngineConfig
from engine.server.request_handler import RequestHandler

logger = logging.getLogger(__name__)
_DEFAULT_CONFIG = EngineConfig()


class HoneypotHTTPServer:
    def __init__(
        self,
        host: str,
        port: int,
        handler: RequestHandler,
        config: EngineConfig = _DEFAULT_CONFIG,
    ) -> None:
        self.host = host
        self.port = port
        self._handler = handler
        self._config = config
        self._server: asyncio.AbstractServer | None = None
        self._sem = asyncio.Semaphore(config.max_connections)
        self.running = False

    async def start(self) -> None:
        self._server = await asyncio.start_server(self._accept, self.host, self.port)
        self.running = True
        logger.info("Honeypot HTTP listener on %s:%s", self.host, self.port)

    async def stop(self) -> None:
        self.running = False
        if self._server is not None:
            self._server.close()
            await self._server.wait_closed()
            self._server = None
        logger.info("Honeypot HTTP listener stopped")

    async def _accept(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        if self._sem.locked() and self._sem._value == 0:
            writer.close()
            try:
                await writer.wait_closed()
            except Exception:
                pass
            return
        async with self._sem:
            await self._handler.handle(reader, writer)
