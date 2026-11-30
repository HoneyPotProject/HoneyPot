"""IP validation and classification using the standard library."""

import ipaddress


def normalize_ip(value: str) -> str:
    """Return the canonical text form. Raises ValueError if not a valid IP."""
    ip = ipaddress.ip_address(value.strip())  # raises ValueError by itself
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        return str(ip.ipv4_mapped)  # "::ffff:1.2.3.4" is really the IPv4 address 1.2.3.4
    return str(ip)


def is_loopback(ip: str) -> bool:
    return ipaddress.ip_address(ip).is_loopback


def is_private(ip: str) -> bool:
    return ipaddress.ip_address(ip).is_private
