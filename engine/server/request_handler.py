"""Per-connection handler for incoming requests on the decoy honeypot port."""

from __future__ import annotations

import asyncio
import logging

from engine.collectors.request_collector import RequestCollector
from engine.core.config import EngineConfig
from engine.core.engine import DetectionEngine
from engine.events.event_processor import EventProcessor
from engine.server.response_simulator import simulate_response

logger = logging.getLogger(__name__)


class RequestHandler:
    """Handles an individual TCP connection to the honeypot HTTP listener."""

    def __init__(
        self,
        engine: DetectionEngine,
        processor: EventProcessor,
        config: EngineConfig | None = None,
    ) -> None:
        self.engine = engine
        self.processor = processor
        self.config = config or EngineConfig()
        self.collector = RequestCollector(self.config)

    async def handle(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        peer = writer.get_extra_info("peername")
        source_ip = peer[0] if peer else "127.0.0.1"
        source_port = peer[1] if peer else 0

        try:
            # Read raw request bytes with timeout
            raw_data = await asyncio.wait_for(
                reader.read(65_536),
                timeout=self.config.request_timeout_seconds,
            )

            if not raw_data:
                return

            # 1. Collect RequestContext
            ctx = self.collector.collect(raw_data, source_ip, source_port)

            # 2. Run detection engine
            results = self.engine.analyze(ctx)

            # 3. Process events and pass to EventSink
            if results:
                await self.processor.process(ctx, results)

            # 4. Return realistic fake HTTP response
            response_bytes = simulate_response(ctx.path, ctx.method)
            writer.write(response_bytes)
            await writer.drain()

        except asyncio.TimeoutError:
            logger.debug("Honeypot connection timed out from %s", source_ip)
        except Exception:
            logger.exception("Error handling honeypot connection from %s", source_ip)
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass
