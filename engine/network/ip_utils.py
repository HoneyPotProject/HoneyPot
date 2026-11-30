"""IP validation, private/public classification, and normalization."""

from __future__ import annotations

import ipaddress


def normalize_ip(value: str) -> str:
    return str(ipaddress.ip_address(value.strip()))


def is_private(value: str) -> bool:
    addr = ipaddress.ip_address(value.strip())
    return bool(addr.is_private or addr.is_loopback or addr.is_link_local)


def classify(value: str) -> str:
    addr = ipaddress.ip_address(value.strip())
    if addr.is_loopback:
        return "loopback"
    if addr.is_private:
        return "private"
    if addr.is_link_local:
        return "link_local"
    if addr.is_multicast:
        return "multicast"
    return "public"
