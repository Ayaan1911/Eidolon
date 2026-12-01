"""Exercise ONLY the local Compose stack, including data surviving container replacement.

Run after `docker compose up --build --detach --wait`. No cloud URL is accepted.
Creates one temporary local trap and a synthetic alert; never opens a trap link or sends a push.
"""

import json
from pathlib import Path
import subprocess
import sys
import urllib.error
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[1]
LOCAL_DATABASE = "postgresql://eidolon:local-compose-only@/eidolon_dev?host=/var/run/postgresql"
LOCAL_ADMIN = "local-demo-admin-only"
REQUIRED_ENV = {
    "DATABASE_URL": LOCAL_DATABASE,
    "EIDOLON_ENV": "dev",
    "NTFY_TOPIC": "",
    "GITHUB_TOKEN": "",
    "PYTHON_DOTENV_DISABLED": "1",
    "PUBLIC_BASE_URL": "http://localhost:8001",
    "ADMIN_KEY": LOCAL_ADMIN,
}


def require_local_environment(env):
    if any(env.get(key) != value for key, value in REQUIRED_ENV.items()):
        raise RuntimeError("Refusing smoke test: expected the isolated local Compose environment.")


def compose(*args):
    result = subprocess.run(
        ["docker", "compose", "--project-directory", str(ROOT), "-f", str(ROOT / "compose.yaml"), *args],
        cwd=ROOT, capture_output=True, text=True, timeout=180,
    )
    if result.returncode:
        # Docker errors may include configuration. Do not echo their bodies here.
        raise RuntimeError("Compose command failed. Check Docker access and local container status privately.")
    return result.stdout.strip()


def backend_python(code):
    return compose("exec", "-T", "backend", "python", "-c", code)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


# Ignore host proxy variables and refuse redirects: requests must stay on loopback.
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())


def request(path, *, method="GET", payload=None, token=None, frontend=False, expected=200):
    origin = "http://127.0.0.1:5173" if frontend else "http://127.0.0.1:8001"
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(origin + path, data=data, headers=headers, method=method)
    try:
        response = HTTP.open(req, timeout=15)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        if response.status != expected:
            raise RuntimeError(f"Local {method} {path} returned {response.status}; expected {expected}.")
        return response.read()


def main():
    config = json.loads(compose("config", "--format", "json"))
    if config.get("name") != "eidolon-dev":
        raise RuntimeError("Refusing smoke test: unexpected Compose project.")
    require_local_environment(config["services"]["backend"]["environment"])
    # Check the RUNNING container too: a valid file does not prove it was recreated.
    actual = backend_python(
        "import json, os; print(json.dumps({key: os.environ.get(key) for key in "
        + repr(list(REQUIRED_ENV)) + "}))"
    )
    require_local_environment(json.loads(actual))
    if json.loads(request("/ready"))["status"] != "ready":
        raise RuntimeError("Local database is not ready.")
    if json.loads(request("/health"))["status"] != "ok":
        raise RuntimeError("Local API is not healthy.")
    if b"<html" not in request("/dossier", frontend=True).lower():
        raise RuntimeError("Frontend deep link did not serve the application.")
    request("/api/traps/alerts", expected=401)
    token = json.loads(request("/api/admin/login", method="POST", payload={"passphrase": LOCAL_ADMIN}))["token"]
    request("/api/traps/alerts", token=token)
    trap_id = None
    try:
        trap_name = "Compose smoke " + uuid.uuid4().hex[:8]
        created = json.loads(request("/api/traps", method="POST", token=token,
                                     payload={"name": trap_name}))
        trap_id = created["id"]
        if created["trap_url"] != "http://localhost:8001/trap/" + trap_id:
            raise RuntimeError("Local trap URL has an unexpected origin.")
        # Insert a labelled synthetic row without hitting /trap or any enrichment/push service.
        backend_python(
            "from database import Alert, SessionLocal; "
            "db = SessionLocal(); "
            "db.add(Alert(trap_id=" + repr(trap_id) + ", ip='127.0.0.1', location='Synthetic Compose check', "
            "latitude=0, longitude=0, isp='Local', browser='Smoke', os='Compose', device='Fixture')); "
            "db.commit(); db.close()"
        )
        before = {name: compose("ps", "-q", name) for name in ("db", "backend")}
        compose("up", "--detach", "--force-recreate", "--wait", "--wait-timeout", "120", "db", "backend")
        for name, old_id in before.items():
            if not old_id or compose("ps", "-q", name) == old_id:
                raise RuntimeError("Persistence check did not replace the local containers.")
        # The same admin token must still work; both secrets remain stable across recreation.
        alerts = json.loads(request("/api/traps/alerts", token=token))
        matching = [alert for alert in alerts if alert["trap_id"] == trap_id]
        if len(matching) != 1 or matching[0]["location"] != "Synthetic Compose check":
            raise RuntimeError("The local alert did not survive container replacement.")
        backend_python(
            "from database import Trap, SessionLocal; db = SessionLocal(); "
            "assert db.get(Trap, " + repr(trap_id) + ").name == " + repr(trap_name) + "; db.close()"
        )
    finally:
        if trap_id:
            request("/api/traps/" + trap_id, method="DELETE", token=token, expected=204)
    print("PASS: frontend, readiness, admin protection and trap/alert persistence across container replacement.")
    print("Local synthetic data was removed. No trap links or notifications were triggered.")


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, OSError, ValueError, KeyError, subprocess.SubprocessError):
        print("STOP: local Compose verification failed. Check Docker access, `docker compose ps` and local logs privately.", file=sys.stderr)
        sys.exit(1)
