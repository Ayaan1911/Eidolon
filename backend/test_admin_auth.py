"""Admin auth checks: login, token verification, and which endpoints are locked.

Run from backend/:  python -m pytest test_admin_auth.py
Fixtures (fresh in-memory DB, env, rate-limit reset) come from conftest.py.
"""

from services import admin_auth
from services.honeytoken import generate_token

NEW_TRAP = {"name": "Prod DB — backup"}


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_token_rules():
    token, expires_at = admin_auth.issue_token()
    assert admin_auth.is_valid_admin_token(token)
    assert not admin_auth.is_valid_admin_token(None)
    assert not admin_auth.is_valid_admin_token("")
    assert not admin_auth.is_valid_admin_token(token[:-1] + ("0" if token[-1] != "0" else "1"))
    # Expiry is baked into the signed payload: past it, the same token is dead...
    assert not admin_auth.is_valid_admin_token(token, now=expires_at + 1)
    # ...and rewriting the expiry to extend it breaks the signature.
    _, _, sig = token.rpartition(".")
    assert not admin_auth.is_valid_admin_token(f"{admin_auth.TOKEN_PREFIX}{expires_at + 9999}.{sig}")
    # A honeytoken (same HMAC key) is not an admin token.
    assert not admin_auth.is_valid_admin_token(generate_token())
    # Non-ASCII garbage must be a clean "no", not a crash.
    assert not admin_auth.is_valid_admin_token(f"{admin_auth.TOKEN_PREFIX}{expires_at}.—é")


def test_rotating_admin_key_revokes_tokens(monkeypatch):
    token, _ = admin_auth.issue_token()
    with monkeypatch.context() as m:
        m.setenv("ADMIN_KEY", "a different passphrase")
        assert not admin_auth.is_valid_admin_token(token)
    assert admin_auth.is_valid_admin_token(token)


def test_locked_endpoints_reject_without_valid_token(client):
    expired, _ = admin_auth.issue_token(now=0)
    for headers in (None, bearer("nonsense"), bearer(expired), {"Authorization": "Basic abc"}):
        r = client.post("/api/traps", json=NEW_TRAP, headers=headers)
        assert r.status_code == 401 and r.json() == {"detail": "Unauthorized"}, (headers, r.text)
        assert client.get("/api/traps/alerts", headers=headers).status_code == 401


def test_locked_endpoints_accept_valid_token(client):
    token, _ = admin_auth.issue_token()
    r = client.post("/api/traps", json=NEW_TRAP, headers=bearer(token))
    assert r.status_code == 200 and "trap_url" in r.json()
    assert client.get("/api/traps/alerts", headers=bearer(token)).status_code == 200


def test_public_endpoints_stay_public(client):
    # Mirror tools must not need a token. (deploy-decoy used to be listed here; Pass 4
    # made it admin-only, see test_mint_routes.py.)
    assert client.post("/api/exposure/email", json={"email": "bad"}).status_code == 422  # reachable, no token asked
    assert client.get("/health").status_code == 200


def test_login(client, monkeypatch, admin_key):
    # Login is rate limited to 5/minute per IP (the limiter is reset before each test).
    wrong = client.post("/api/admin/login", json={"passphrase": "nope"})
    assert wrong.status_code == 401 and wrong.json() == {"detail": "Unauthorized"}
    ok = client.post("/api/admin/login", json={"passphrase": admin_key})
    assert ok.status_code == 200
    body = ok.json()
    assert admin_auth.is_valid_admin_token(body["token"]) and body["expires_at"] > 0
    assert client.get("/api/traps/alerts", headers=bearer(body["token"])).status_code == 200

    # ADMIN_KEY unset: even an empty passphrase must not log in.
    with monkeypatch.context() as m:
        m.delenv("ADMIN_KEY")
        assert client.post("/api/admin/login", json={"passphrase": ""}).status_code == 401

    # Brute-force guard: 3 attempts so far in this window, so the 6th is throttled.
    codes = [client.post("/api/admin/login", json={"passphrase": "x"}).status_code for _ in range(3)]
    assert codes[-1] == 429, codes



# --- login brute force: a per-address limit is not enough when the address can be rotated ---

from routers import admin  # noqa: E402


def spoofed(ip: str) -> dict:
    return {"CF-Connecting-IP": ip}


def fail_from_many_addresses(client, count: int, start: int = 0) -> list[int]:
    return [
        client.post("/api/admin/login", json={"passphrase": "wrong"}, headers=spoofed(f"198.51.100.{start + i}")).status_code
        for i in range(count)
    ]


def test_rotating_addresses_cannot_guess_forever(client, admin_key, monkeypatch):
    monkeypatch.setenv("RENDER", "true")  # a header-trusting host: the address is whatever the header says
    limit = admin.GLOBAL_FAILED_LOGIN_LIMIT
    assert set(fail_from_many_addresses(client, limit)) == {401}
    # Locked for everyone, whatever the address, even with the right passphrase.
    locked = client.post("/api/admin/login", json={"passphrase": admin_key}, headers=spoofed("192.0.2.99"))
    assert locked.status_code == 429 and int(locked.headers["Retry-After"]) <= 60


def test_lockout_ends_within_a_minute(client, admin_key, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    clock = [5000.0]
    monkeypatch.setattr(admin, "_monotonic", lambda: clock[0])
    fail_from_many_addresses(client, admin.GLOBAL_FAILED_LOGIN_LIMIT)
    clock[0] += 61
    assert client.post("/api/admin/login", json={"passphrase": admin_key}, headers=spoofed("192.0.2.99")).status_code == 200


def test_successful_logins_do_not_count_toward_the_lockout(client, admin_key, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    codes = [
        client.post("/api/admin/login", json={"passphrase": admin_key}, headers=spoofed(f"198.51.100.{i}")).status_code
        for i in range(admin.GLOBAL_FAILED_LOGIN_LIMIT + 3)
    ]
    assert set(codes) == {200}


def test_rejected_attempts_during_lockout_do_not_extend_it(client, admin_key, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    clock = [5000.0]
    monkeypatch.setattr(admin, "_monotonic", lambda: clock[0])
    fail_from_many_addresses(client, admin.GLOBAL_FAILED_LOGIN_LIMIT)
    for i in range(10):  # an attacker hammering while locked out
        clock[0] += 5
        client.post("/api/admin/login", json={"passphrase": "wrong"}, headers=spoofed(f"203.0.113.{i}"))
    clock[0] += 20  # 70 s after the failures
    assert client.post("/api/admin/login", json={"passphrase": admin_key}, headers=spoofed("192.0.2.99")).status_code == 200


def test_rotating_inside_one_ipv6_64_still_hits_the_per_address_limit(client, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    codes = [
        client.post("/api/admin/login", json={"passphrase": "wrong"}, headers=spoofed(f"2001:db8:5:5:{i:x}::1")).status_code
        for i in range(6)
    ]
    assert codes == [401] * 5 + [429]
