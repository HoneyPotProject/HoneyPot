"""Collect normalized request strings for signature detectors."""

from __future__ import annotations

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.normalizer import normalize

_DEFAULT_CONFIG = EngineConfig()


def iter_payloads(context: RequestContext, config: EngineConfig = _DEFAULT_CONFIG) -> list[str]:
    """Return normalized path, query values, and body for pattern matching."""
    body = context.body if isinstance(context.body, str) else str(context.body or "")
    values = [
        normalize(context.path, config),
        normalize(body, config, plus_as_space=True),
    ]
    for value in context.query_params.values():
        values.append(normalize(value, config, plus_as_space=True))
    return values


def clip_evidence(text: str, limit: int = 200) -> str:
    return text[:limit]
