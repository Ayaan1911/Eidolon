"""Operator-run notification rehearsal for the local Compose stack only.

Requires an explicit SEND after subscribing to a new, randomly generated test topic.
Never accepts a production URL, existing topic or server credential. CI uses mocks only.
"""

import json
import re
import secrets
import subprocess
import sys

import smoke_compose as smoke

TOPIC_PATTERN = re.compile(r"eidolon-rehearsal-[0-9a-f]{32}")
ENV_KEYS = list(smoke.REQUIRED_ENV)


def running_environment():
    return json.loads(smoke.backend_python(
        "import json, os; print(json.dumps({key: os.environ.get(key) for key in "
        + repr(ENV_KEYS) + "}))"
    ))


def require_test_environment(env, topic):
    if not TOPIC_PATTERN.fullmatch(topic) or env.get("NTFY_TOPIC") != topic:
        raise RuntimeError("Refusing rehearsal: the running container must use this fresh test topic.")
    smoke.require_local_environment({**env, "NTFY_TOPIC": ""})


def enable_test_topic(topic):
    if not TOPIC_PATTERN.fullmatch(topic):
        raise RuntimeError("Refusing rehearsal: invalid test-topic format.")
    # Feed the override through stdin: no topic/configuration file is saved to the repository.
    override = {"services": {"backend": {"environment": {"NTFY_TOPIC": topic}}}}
    result = subprocess.run(
        ["docker", "compose", "--project-directory", str(smoke.ROOT),
         "-f", str(smoke.ROOT / "compose.yaml"), "-f", "-",
         "up", "--detach", "--no-deps", "--wait", "--wait-timeout", "120", "backend"],
        input=json.dumps(override), cwd=smoke.ROOT, capture_output=True, text=True, timeout=180,
    )
    if result.returncode:
        raise RuntimeError("The local test container could not start. Check Docker status privately.")


def restore_notifications_disabled():
    try:
        smoke.compose("up", "--detach", "--no-deps", "--wait", "--wait-timeout", "120", "backend")
        smoke.require_local_environment(running_environment())
    except (RuntimeError, OSError, ValueError, KeyError, subprocess.SubprocessError):
        raise RuntimeError(
            "Local notification settings could not be restored. Run: "
            "docker compose -f compose.yaml up --detach --no-deps --wait --wait-timeout 120 backend"
        ) from None


def main():
    config = json.loads(smoke.compose("config", "--format", "json"))
    if config.get("name") != "eidolon-dev":
        raise RuntimeError("Refusing rehearsal: unexpected Compose project.")
    smoke.require_local_environment(config["services"]["backend"]["environment"])
    smoke.require_local_environment(running_environment())
    if json.loads(smoke.request("/ready"))["status"] != "ready":
        raise RuntimeError("The local API/database must be ready first.")

    topic = "eidolon-rehearsal-" + secrets.token_hex(16)
    print("This rehearsal requests TWO notifications from your LOCAL API: trap visit and decoy key.")
    print("It uses a fresh ntfy topic. Keep the topic/link private; do not paste it into chat.")
    print("Open this link and subscribe, or subscribe to the same topic in your ntfy phone app:")
    print("https://ntfy.sh/" + topic)
    print("Keep the subscription open. The test sends local request details to ntfy and IP enrichment to ipwho.is.")
    if input("When subscribed, type SEND to request the two test notifications (anything else cancels): ").strip() != "SEND":
        print("Cancelled. No local configuration was changed and no test notifications were requested.")
        return

    trap_id = None
    token = None
    received = False
    # Set up cleanup BEFORE applying the override: a failed up can still replace a container.
    try:
        enable_test_topic(topic)
        require_test_environment(running_environment(), topic)
        token = json.loads(smoke.request("/api/admin/login", method="POST",
                                        payload={"passphrase": smoke.LOCAL_ADMIN}))["token"]
        name = "Notification rehearsal " + secrets.token_hex(4)
        created = json.loads(smoke.request("/api/traps", method="POST", token=token,
                                          payload={"name": name, "context": "local notification rehearsal"}))
        trap_id = created["id"]
        if not re.fullmatch(r"[0-9a-f]{8}", trap_id):
            raise RuntimeError("Local test trap returned an unexpected ID.")
        if created["trap_url"] != "http://localhost:8001/trap/" + trap_id:
            raise RuntimeError("Local test trap returned an unexpected origin.")
        print("1. Requesting the local trap-visit notification...")
        smoke.request("/trap/" + trap_id)
        decoy = json.loads(smoke.request("/api/traps/honeytoken", method="POST", token=token))
        print("2. Requesting the local decoy-key notification (its API response is intentionally 401)...")
        smoke.request("/api/internal/verify", token=decoy["token"], expected=401)
        print("Look for both titles in the subscription:")
        print("  Trap '" + name + "' triggered")
        print("  Honeytoken triggered")
        print("Allow up to 30 seconds for background enrichment/delivery; an API response is not delivery proof.")
        received = input("Did BOTH matching messages appear? Type YES, or anything else for unverified: ").strip() == "YES"
        alerts = json.loads(smoke.request("/api/traps/alerts", token=token))
        if not any(alert["trap_id"] == trap_id for alert in alerts):
            raise RuntimeError("The local trap visit did not appear in stored alerts.")
    finally:
        try:
            if token and trap_id and re.fullmatch(r"[0-9a-f]{8}", trap_id):
                smoke.request("/api/traps/" + trap_id, method="DELETE", token=token, expected=204)
        finally:
            restore_notifications_disabled()

    if received:
        print("PASS: operator confirmed both local trap and decoy-key messages in the ntfy subscription.")
    else:
        print("UNVERIFIED: both notifications were not confirmed; do not mark delivery complete.")
    print("Local test trap/alerts removed; notifications restored to disabled.")
    print("Unsubscribe from the temporary topic. Production notification delivery remains unverified.")


if __name__ == "__main__":
    try:
        main()
    except RuntimeError as error:
        # All RuntimeError messages above and in smoke_compose are constant or local-route-only.
        print("STOP: " + str(error), file=sys.stderr)
        sys.exit(1)
    except (OSError, ValueError, KeyError, EOFError, subprocess.SubprocessError):
        print("STOP: local notification rehearsal failed. Inspect Docker status privately; do not share topic URLs or tokens.", file=sys.stderr)
        sys.exit(1)
    except KeyboardInterrupt:
        print("Cancelled. Check local Docker status if cleanup was interrupted.", file=sys.stderr)
        sys.exit(130)
