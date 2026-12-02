# Local notification delivery rehearsal

This is an operator-run end-to-end check of the local trap and decoy-key routes through the real ntfy.sh service to a subscription you watch.
It uses the development Compose stack and a new random topic for each run. It does not use Render, Neon or the production topic.

## Run

Keep Docker Desktop running in Linux-container mode. From regular PowerShell:

```powershell
cd D:\Projects\Eidolon
docker compose -f compose.yaml up --detach --wait --wait-timeout 180
.\.venv\Scripts\python.exe scripts\rehearse_notifications.py
```

The helper first checks both the Compose configuration and the running backend: the local socket database, dummy admin passphrase, dev mode, disabled dotenv and empty notification topic must match the known local stack.
It never accepts a cloud URL, existing topic or production passphrase.

1. Open the fresh ntfy link printed in **your terminal** and subscribe. Alternatively, subscribe to its topic using your ntfy phone app. Keep the subscription open.
2. Only after subscribing, type **`SEND`** in PowerShell. Any other answer cancels before changing configuration or triggering anything.
3. The helper temporarily enables only this topic in the local backend. It creates a disposable trap, visits it once, mints a decoy key and calls the verifier once. The verifier's `401` is intentional: a valid decoy still looks invalid to its caller.
4. Watch for **both** notifications: `Trap 'Notification rehearsal ...' triggered` (match the title shown by the script) and `Honeytoken triggered`. Allow up to 30 seconds for background work.
5. Type **`YES`** only if both matching messages appeared. Otherwise report unverified; an HTTP response or stored alert is not proof of receipt.

The script removes only its own local trap/alert records, recreates the backend with the default topic disabled, and verifies the setting before printing success.
It also attempts cleanup/restoration after errors and Ctrl+C. It leaves existing local records and database volumes in place.

Success ends with:

```text
PASS: operator confirmed both local trap and decoy-key messages in the ntfy subscription.
Local test trap/alerts removed; notifications restored to disabled.
Unsubscribe from the temporary topic. Production notification delivery remains unverified.
```

Share only the final result or a redacted failure message. Keep topic links, admin tokens and decoy keys private. Unsubscribe from the temporary topic afterward.

## Data and limits

The two requests use the real application paths, so the notification body includes local request metadata. IP enrichment contacts ipwho.is using the local container peer address. ntfy.sh receives the notification content and connection metadata; the enrichment/notification providers see the connecting public address as usual.
An unreserved ntfy topic is public to anyone who knows its name. The generated 128-bit random suffix reduces guessing; it is not authenticated topic access. No test URL or token is written to a repository file.

This briefly recreates the local backend. Avoid interacting with other local trap URLs while it runs, because notifications are temporarily enabled for the stack.
If Docker stops or the terminal is forcibly closed, restoration cannot be guaranteed. Restore the base configuration with:

```powershell
docker compose -f compose.yaml up --detach --no-deps --wait --wait-timeout 120 backend
```

If a test row remains after an interrupted run, inspect local records before deleting anything; no reset of the database is required.

A `PASS` records the operator seeing messages in their subscription. It does not independently verify an OS popup, locked-phone/background delivery, durable retries, or production's deployed topic/settings. Those observations must be recorded separately. The current app has best-effort background notification work, not a durable delivery queue.

## Automated checks and evidence

`python -m unittest discover -s scripts -v` includes cancellation, local-environment/topic guards, both request paths, missing confirmation, and cleanup/restoration failures. All Docker and HTTP operations in these tests are mocked; CI never sends test notifications.

December 2, 2026: the operator ran the helper in regular PowerShell and provided its PASS output, including successful local test-record cleanup and restoration to notifications disabled. After checking the ntfy topic, the operator explicitly confirmed that both the trap and decoy-key messages were present. This records real local application-to-ntfy-to-subscription delivery, based on operator observation. The agent did not independently access the subscription or Docker engine, and production delivery remains unverified.

The helper's 10 new tests and four existing smoke-script tests passed, with script lint passing. The normal development stack continues to default to notifications disabled. [PR #13](https://github.com/Ayaan1911/Eidolon/pull/13) merged at `2b250dc`; all five jobs in the [post-merge workflow](https://github.com/Ayaan1911/Eidolon/actions/runs/46768561555) passed, including the mocked helper tests in the Compose job. Publication is complete for this local rehearsal scope.

References: [ntfy web subscriptions](https://docs.ntfy.sh/subscribe/web/), [ntfy publishing and topic access](https://docs.ntfy.sh/publish/), [local container setup](local-containers.md), [remaining phases](../../notes.md).
