"""A trap stores a bounded number of hits per hour, but still counts every visit.

Without a cap, a flood of requests to one trap URL writes a database row, a geolocation lookup
and a parse for each, filling the free database. The counter keeps the true visit total.

Run from backend/:  python -m pytest test_trap_hit_cap.py
"""

import pytest

from database import Alert, Trap
from routers import traps

CAP = 3
DEFAULT_CAP = getattr(traps, "MAX_STORED_HITS_PER_HOUR", None)  # read before the fixture shrinks it


@pytest.fixture(autouse=True)
def _small_cap(monkeypatch, make_trap):
    monkeypatch.setattr(traps, "MAX_STORED_HITS_PER_HOUR", CAP)
    make_trap("t1")
    make_trap("t2")


@pytest.fixture
def counts(session_factory):
    def get(trap_id="t1"):
        with session_factory() as db:
            stored = db.query(Alert).filter(Alert.trap_id == trap_id).count()
            counted = db.query(Trap).filter(Trap.id == trap_id).one().trigger_count
            return stored, counted

    return get


def test_default_cap_is_sixty_per_hour():
    assert DEFAULT_CAP == 60


def test_hits_over_the_cap_are_counted_but_not_stored(client, counts):
    for _ in range(CAP + 4):
        assert client.get("/trap/t1").status_code == 200
    assert counts() == (CAP, CAP + 4)


def test_the_cap_is_per_trap(client, counts):
    for _ in range(CAP + 2):
        client.get("/trap/t1")
    client.get("/trap/t2")
    assert counts("t2") == (1, 1)


def test_storing_resumes_in_the_next_hour(client, counts, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(traps, "_monotonic", lambda: clock[0])
    for _ in range(CAP + 1):
        client.get("/trap/t1")
    assert counts() == (CAP, CAP + 1)
    clock[0] += 3601
    client.get("/trap/t1")
    assert counts() == (CAP + 1, CAP + 2)


def test_over_cap_hits_skip_geolocation(client, monkeypatch):
    looked_up = []

    async def lookup(ip):
        looked_up.append(ip)
        return {}

    monkeypatch.setattr(traps, "lookup_ip", lookup)
    for _ in range(CAP + 5):
        client.get("/trap/t1")
    assert len(looked_up) == CAP


def test_over_cap_hits_do_not_add_pushes(client, monkeypatch):
    sent = []

    async def record(title, fields):
        sent.append(title)

    monkeypatch.setattr(traps, "send_ntfy_alert", record)
    for _ in range(CAP + 5):
        client.get("/trap/t1")
    assert len(sent) == 1  # the five-minute suppression is unchanged


def test_login_submissions_share_the_cap(client, counts):
    for _ in range(CAP + 2):
        assert client.post("/trap/t1/login", json={"email": "a@b.test", "password_length": 4}).status_code == 204
    assert counts()[0] == CAP


def test_alert_list_reports_the_total_visit_count(client, admin_key):
    for _ in range(CAP + 4):
        client.get("/trap/t1")
    login = client.post("/api/admin/login", json={"passphrase": admin_key})
    rows = client.get("/api/traps/alerts", headers={"Authorization": f"Bearer {login.json()['token']}"}).json()
    assert len(rows) == CAP
    assert {r["trap_hits"] for r in rows} == {CAP + 4}
