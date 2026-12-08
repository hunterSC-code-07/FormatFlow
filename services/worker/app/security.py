import ipaddress
import re
import socket
from pathlib import Path
from urllib.parse import urlparse

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")
_BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "metadata.google.internal",
}


def sanitize_filename(filename: str, fallback: str = "upload.bin") -> str:
    """Return a safe basename without directory traversal or control characters."""
    base = Path(filename or fallback).name
    cleaned = _SAFE_NAME_RE.sub("_", base).strip("._")
    return cleaned or fallback


def _is_forbidden_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_public_url(raw_url: str) -> str:
    """Validate an HTTP(S) URL and reject loopback, private, or metadata targets."""
    url = raw_url.strip()
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Only http:// and https:// URLs are supported.")
    if not parsed.hostname:
        raise ValueError("URL must include a valid hostname.")

    host = parsed.hostname.lower().rstrip(".")
    if host in _BLOCKED_HOSTNAMES or host.endswith(".local") or host.endswith(".internal"):
        raise ValueError(f"Host '{host}' is not allowed for remote rendering.")

    # Reject literal private/loopback IPs directly
    try:
        literal_ip = ipaddress.ip_address(host)
        if _is_forbidden_ip(literal_ip):
            raise ValueError("Private or loopback IP addresses are not allowed.")
        return url
    except ValueError as exc:
        if "not allowed" in str(exc):
            raise

    # Resolve DNS when available and reject private/loopback targets
    try:
        addr_infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
        for info in addr_infos:
            ip_str = info[4][0].split("%")[0]
            resolved_ip = ipaddress.ip_address(ip_str)
            if _is_forbidden_ip(resolved_ip):
                raise ValueError("Target hostname resolves to a private or loopback IP.")
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve hostname '{host}'.") from exc

    return url
