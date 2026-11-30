"""Per-connection honeypot request handling."""

from __future__ import annotations

import asyncio
import logging

from engine.collectors.request_collector import RequestCollector
from engine.core.config import EngineConfig
from engine.core.engine import DetectionEngine
from engine.events.event_processor import EventProcessor
from engine.server.response_simulator import ResponseSimulator

logger = logging.getLogger(__name__)
_MAX_READ = 65_536
_DEFAULT_CONFIG = EngineConfig()


class RequestHandler:
    def __init__(
        self,
        collector: RequestCollector,
        engine: DetectionEngine,
        processor: EventProcessor,
        simulator: ResponseSimulator,
        config: EngineConfig = _DEFAULT_CONFIG,
    ) -> None:
        self._collector = collector
        self._engine = engine
        self._processor = processor
        self._simulator = simulator
        self._config = config

    async def handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        peer = writer.get_extra_info("peername")
        source_ip = "0.0.0.0"
        source_port = 0
        if peer:
            source_ip = str(peer[0])
            source_port = int(peer[1]) if len(peer) > 1 else 0

        context = None
        try:
            raw = await asyncio.wait_for(reader.read(_MAX_READ), timeout=self._config.request_timeout_seconds)
            context = self._collector.collect(raw, source_ip, source_port)
            results = self._engine.analyze(context)
            await self._processor.process(context, results)
            response = self._simulator.respond(context)
        except Exception:
            logger.exception("Honeypot request handling failed from %s", source_ip)
            response = self._simulator.respond(None)

        try:
            writer.write(response)
            await writer.drain()
        except Exception:
            logger.debug("Failed writing honeypot response to %s", source_ip)
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass
