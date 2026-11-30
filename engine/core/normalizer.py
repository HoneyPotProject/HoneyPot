"""Normalize untrusted input before detection.

Attackers encode payloads to evade simple string checks.
This module decodes, cleans, and normalizes text so detectors
can match patterns reliably.
"""

from __future__ import annotations

import re
import unicodedata
from urllib.parse import unquote, unquote_plus

from engine.core.config import EngineConfig

_DEFAULT_CONFIG = EngineConfig()
MAX_INPUT_LENGTH = 8_192
_WHITESPACE = re.compile(r"\s+")


def normalize(
    text: str | None,
    config: EngineConfig | int | None = None,
    max_rounds: int | None = None,
    plus_as_space: bool = False,
) -> str:
    """Decode, clean and lowercase untrusted text.

    Steps:
      1. Truncate to MAX_INPUT_LENGTH.
      2. Bounded repeated URL-decoding.
      3. Remove null bytes.
      4. Unicode NFKC normalization (lookalikes → standard form).
      5. Lowercase and collapse whitespace.
    """
    if text is None:
        return ""
    if not isinstance(text, str):
        text = str(text)

    if isinstance(config, int):
        max_rounds = config
        config = _DEFAULT_CONFIG
    elif config is None:
        config = _DEFAULT_CONFIG

    rounds = max_rounds if max_rounds is not None else config.max_decode_rounds
    decode = unquote_plus if plus_as_space else unquote

    result = text[:MAX_INPUT_LENGTH]
    for _ in range(max(1, rounds)):
        decoded = decode(result)
        if decoded == result:
            break
        result = decoded[:MAX_INPUT_LENGTH]

    result = result.replace("\x00", "")
    result = unicodedata.normalize("NFKC", result)
    result = result.lower()
    result = _WHITESPACE.sub(" ", result).strip()
    return result[:MAX_INPUT_LENGTH]
