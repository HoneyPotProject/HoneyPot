"""Asynchronous HTTP decoy listener for untrusted traffic."""

from __future__ import annotations

import asyncio
import logging

from engine.core.config import EngineConfig
from engine.server.request_handler import RequestHandler

logger = logging.getLogger(__name__)


class HoneypotHTTPServer:
    """Decoy HTTP listener opened on the honeypot port (e.g. 8080)."""

    def __init__(
        self,
        host: str,
        port: int,
        handler: RequestHandler,
        config: EngineConfig | None = None,
    ) -> None:
        self.host = host
        self.port = port
        self.handler = handler
        self.config = config or EngineConfig()
        self._server: asyncio.Server | None = None
        self._running: bool = False

    @property
    def running(self) -> bool:
        return self._running and self._server is not None and self._server.is_serving()

    async def start(self) -> None:
        """Start the asyncio TCP server."""
        if self._running:
            return

        try:
            self._server = await asyncio.start_server(
                self.handler.handle,
                self.host,
                self.port,
            )
            self._running = True
            logger.info("Honeypot HTTP decoy listener running on %s:%d", self.host, self.port)
        except Exception:
            logger.exception("Failed to bind honeypot listener on %s:%d", self.host, self.port)
            raise

    async def stop(self) -> None:
        """Stop serving and close all connections."""
        if not self._running or self._server is None:
            return

        self._running = False
        self._server.close()
        try:
            await self._server.wait_closed()
        except Exception:
            pass
        logger.info("Honeypot HTTP decoy listener stopped")
