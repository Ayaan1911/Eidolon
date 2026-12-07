"""The one place that decides which IP address a request "comes from".

Used for rate limiting and for the IP stored in trap alerts, so both agree.

X-Forwarded-For is a header any client can send. Behind a proxy it looks like
"<whatever the client claimed>, <added by proxy 1>, <added by proxy 2>": each proxy
appends the address it saw to the RIGHT. So only the entries nearest the right end were
written by proxies we control; anything on the left may be forged. That is why this
counts from the right and never reads the leftmost entry.
"""

import ipaddress
import os

from fastapi import Request

# How many reverse proxies sit between the internet and this app (Render's, ...).
# 0 = none: ignore X-Forwarded-For entirely and use the socket's peer address.
TRUSTED_PROXY_HOPS_ENV = "TRUSTED_PROXY_HOPS"
MAX_TRUSTED_PROXY_HOPS = 10  # a sanity limit; real setups use 1 or 2


def trusted_proxy_hops() -> int:
    """TRUSTED_PROXY_HOPS as a small non-negative integer (default 0), or ValueError."""
    raw = os.environ.get(TRUSTED_PROXY_HOPS_ENV, "").strip()
    if not raw:
        return 0
    if not raw.isdigit() or int(raw) > MAX_TRUSTED_PROXY_HOPS:
        raise ValueError(f"{TRUSTED_PROXY_HOPS_ENV} must be a whole number from 0 to {MAX_TRUSTED_PROXY_HOPS}")
    return int(raw)


def socket_peer(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _normalise(raw: str) -> str:
    """Canonical text for an address: IPv4-mapped IPv6 ("::ffff:1.2.3.4") becomes plain IPv4, so one
    host cannot appear under two spellings. Raises ValueError if raw is not an IP address."""
    address = ipaddress.ip_address(raw)
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        return str(address.ipv4_mapped)
    return str(address)


def _peer_ip(request: Request) -> str:
    peer = socket_peer(request)
    try:
        return _normalise(peer)
    except ValueError:
        return peer  # "unknown", or a test client's name: not an address, kept as is


def get_client_ip(request: Request) -> str:
    peer = _peer_ip(request)
    if os.environ.get("RENDER") == "true":
        # Render's Cloudflare edge overwrites this header; X-Forwarded-For can retain forged entries.
        try:
            return _normalise(request.headers.get("cf-connecting-ip", ""))
        except ValueError:
            return peer
    hops = trusted_proxy_hops()
    if hops == 0:
        return peer

    entries = [e.strip() for e in request.headers.get("x-forwarded-for", "").split(",")]
    if len(entries) < hops:
        return peer  # fewer proxies than expected: the header is not what we were told to trust
    chosen = entries[-hops]  # 1 = the last entry, 2 = the one before it, ...
    try:
        return _normalise(chosen)
    except ValueError:
        return peer  # not an IP address at all: do not trust it


def rate_limit_key(request: Request) -> str:
    """What rate limits count by. Same as get_client_ip, except an IPv6 address stands for its whole
    /64: one subscriber is normally handed a /64, so counting single addresses would give them
    billions of identities. The stored visitor IP stays the full address; only the limit widens."""
    ip = get_client_ip(request)
    try:
        address = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    if isinstance(address, ipaddress.IPv6Address):
        return str(ipaddress.ip_network((address, 64), strict=False))
    return ip
