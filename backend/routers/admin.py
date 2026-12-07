import threading
import time
from collections import deque

from fastapi import APIRouter, Depends, HTTPException, Request

from models.schemas import AdminLoginRequest, AdminLoginResponse
from routers.exposure import limiter
from services.admin_auth import issue_token, passphrase_matches, require_admin
from services.github_scanner import check_token
from services.client_ip import get_client_ip, socket_peer, trusted_proxy_hops

router = APIRouter(prefix="/api/admin", tags=["admin"])

# Per client IP (see services/client_ip.py), so one guesser cannot lock out the others.
ADMIN_LOGIN_LIMIT = "5/minute"

# Across all addresses: if the address can be rotated or forged (a request reaching the origin
# directly, a whole IPv6 range), the per-address limit above does not slow a guesser. Only FAILED
# attempts count, and while the cap is reached every login is refused for under a minute (the
# window slides; refused attempts are not counted, so hammering does not extend it).
GLOBAL_FAILED_LOGIN_LIMIT = 15
_FAILURE_WINDOW_SECONDS = 60
_failures: deque[float] = deque()
_failures_lock = threading.Lock()
_monotonic = time.monotonic  # a name of our own so tests can move the clock


def _seconds_locked_out() -> int:
    """0 if logins are allowed, else how many seconds until the oldest counted failure ages out."""
    now = _monotonic()
    with _failures_lock:
        while _failures and now - _failures[0] >= _FAILURE_WINDOW_SECONDS:
            _failures.popleft()
        if len(_failures) < GLOBAL_FAILED_LOGIN_LIMIT:
            return 0
        return max(1, int(_FAILURE_WINDOW_SECONDS - (now - _failures[0])) + 1)


def _record_failure() -> None:
    with _failures_lock:
        _failures.append(_monotonic())


@router.post("/login", response_model=AdminLoginResponse)
@limiter.limit(ADMIN_LOGIN_LIMIT)
async def admin_login(request: Request, body: AdminLoginRequest) -> AdminLoginResponse:
    # Deliberately generic: nothing about why a login failed (wrong passphrase,
    # ADMIN_KEY unset) is ever reported back.
    wait = _seconds_locked_out()
    if wait:
        raise HTTPException(status_code=429, detail="Too many failed attempts, try again shortly", headers={"Retry-After": str(wait)})
    if not passphrase_matches(body.passphrase):
        _record_failure()
        raise HTTPException(status_code=401, detail="Unauthorized")
    token, expires_at = issue_token()
    return AdminLoginResponse(token=token, expires_at=expires_at)


# Proxy headers worth looking at when working out how many proxies sit in front of the app.
_PROXY_HEADERS = ["x-forwarded-for", "x-real-ip", "cf-connecting-ip", "true-client-ip", "forwarded", "via"]


@router.get("/diagnostics/client-ip", dependencies=[Depends(require_admin)])
async def client_ip_diagnostics(request: Request) -> dict:
    """Admin-only: what this request looks like to the app, so TRUSTED_PROXY_HOPS can be
    chosen by comparing the resolved IP with your real one. Only headers, no secrets."""
    return {
        "socket_peer": socket_peer(request),
        "headers": {name: request.headers.get(name) for name in _PROXY_HEADERS if request.headers.get(name)},
        "trusted_proxy_hops": trusted_proxy_hops(),
        "resolved_ip": get_client_ip(request),
    }


@router.get("/diagnostics/github-token", dependencies=[Depends(require_admin)])
async def github_token_diagnostics() -> dict:
    """Admin-only: whether the server's GitHub token is accepted (it expires; this says so before a scan does)."""
    return await check_token()
