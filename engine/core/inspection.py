"""Extracts and normalizes inspectable text fields from a RequestContext."""

from dataclasses import dataclass

from engine.core.config import EngineConfig
from engine.core.context import RequestContext
from engine.core.normalizer import normalize

_DEFAULT_CONFIG = EngineConfig()


@dataclass(frozen=True)
class InspectedText:
    """A single normalized text value paired with where it came from."""

    location: str
    text: str


def extract_inspectable_texts(
    context: RequestContext,
    *,
    config: EngineConfig | None = None,
) -> list[InspectedText]:
    """Return normalized non-empty texts from path, query, headers, and body.

    - ``path`` uses ``plus_as_space=False``
    - ``query:<key>`` values are capped at ``max_query_params`` (default 50)
    - ``header:<key>`` values use default normalization
    - ``body`` uses ``plus_as_space=True``
    """
    cfg = config or _DEFAULT_CONFIG
    max_params = getattr(cfg, "max_query_params", 50)
    items: list[InspectedText] = []

    if context.path:
        norm_path = normalize(context.path, plus_as_space=False)
        if norm_path:
            items.append(InspectedText(location="path", text=norm_path))

    for key, value in list(context.query_params.items())[:max_params]:
        if not value:
            continue
        norm_val = normalize(value)
        if norm_val:
            items.append(InspectedText(location=f"query:{key}", text=norm_val))

    for key, value in context.headers.items():
        if not value:
            continue
        norm_val = normalize(value)
        if norm_val:
            items.append(InspectedText(location=f"header:{key}", text=norm_val))

    if context.body:
        norm_body = normalize(context.body, plus_as_space=True)
        if norm_body:
            items.append(InspectedText(location="body", text=norm_body))

    return items