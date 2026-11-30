"""Shared input cleaning used by detectors. Pure function: no I/O, never raises."""

import re
import unicodedata
from urllib.parse import unquote, unquote_plus

# Upper bound on input size, so a huge string can't waste CPU.
MAX_INPUT_LENGTH = 8192

# Compiled once at import time, reused on every call.
_WHITESPACE = re.compile(r"\s+")


def normalize(value: str, *, max_rounds: int = 3, plus_as_space: bool = False) -> str:
    """Decode, clean and lowercase untrusted text.

    Steps:
      1. Cut the input to MAX_INPUT_LENGTH characters.
      2. Bounded repeated URL-decoding (at most max_rounds rounds).
      3. Remove null bytes.
      4. Unicode NFKC normalization (look-alikes -> standard form).
      5. Collapse runs of whitespace into one space.
      6. Lowercase.

    Never resolves "..": the path-traversal detector needs to see it.
    """
    # Weird input (None, numbers, ...) returns "" instead of crashing.
    if not isinstance(value, str):
        return ""

    # Step 1: cap the length BEFORE doing any work.
    result = value[:MAX_INPUT_LENGTH]

    # Step 2: choose the decoder. unquote_plus also turns "+" into a space.
    decode = unquote_plus if plus_as_space else unquote
    for _ in range(max_rounds):
        decoded = decode(result)
        if decoded == result:  # nothing changed, stop early
            break
        result = decoded

    # Step 3: remove null bytes.
    result = result.replace("\x00", "")

    # Step 4: Unicode normalization.
    result = unicodedata.normalize("NFKC", result)

    # Step 5: collapse whitespace.
    result = _WHITESPACE.sub(" ", result)

    # Step 6: lowercase.
    return result.lower()
