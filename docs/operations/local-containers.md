# Local Docker development

This Compose stack runs a local React/Vite server, FastAPI and PostgreSQL 17.
Production remains on Vercel, Render and Neon; this is development packaging, not a hosting migration.

## Start

Use Docker Desktop with **Linux containers**, Docker Compose v2 or newer, and free ports 5173/8001.
The first build downloads base images and dependencies. Images and named volumes use Docker Desktop's configured storage location, even though the repository is on D:.
If keeping container storage on D:, check Docker Desktop's disk-image location before the first build.

From PowerShell:

```powershell
cd D:\Projects\Eidolon
docker compose -f compose.yaml config --quiet
docker compose -f compose.yaml up --build --detach --wait --wait-timeout 180
docker compose -f compose.yaml ps
```

All three services should become healthy. Open <http://localhost:5173>.
The local API is <http://localhost:8001>, readiness is <http://localhost:8001/ready>, and development docs are <http://localhost:8001/docs>.
For local admin login only, use `local-demo-admin-only`. These published dummy values must never be reused for hosting.

The source is copied into images. After editing code, repeat the build/up command; no source directories or host `node_modules` are mounted into containers.
The frontend deliberately runs Vite's development server. Production's HTTPS-origin/CSP build checks remain unchanged.

## Isolation and database storage

- API and frontend ports bind to `127.0.0.1`; this configuration is not a LAN or public deployment.
- No host environment file, real credential, or production connection string is loaded into either image.
- `EIDOLON_ENV=dev`, a local database URL and dummy secrets are fixed in `compose.yaml`. The API disables dotenv loading and notifications; the GitHub token is empty.
- The API and PostgreSQL communicate through a Linux Unix-domain socket in the project-scoped `pgsocket` volume. PostgreSQL does not listen on TCP or publish a database port. Socket authentication uses the local fixture password.
- The socket transport preserves the existing rule requiring TLS for remote database hosts. No production configuration checks were relaxed for Docker.
- `pgdata` holds local database records. Stopping or replacing containers preserves this volume. It is runtime storage, not an independent backup.
- Compose waits for the final PostgreSQL server to become healthy; the API applies Alembic upgrades before starting. The frontend waits for API readiness, including schema revision.
- The API/frontend processes run as non-root users. The API has a read-only root filesystem and a bounded temporary directory for uploads.

Normal email/repository/password checks still contact their providers when you use them. Opening a local trap may call IP enrichment, although pushes are disabled.
The automated smoke check below avoids those paths entirely.

## Verify startup and persistence

After all services are healthy, run this with the project's existing Python environment (only the standard library is used):

```powershell
.\.venv\Scripts\python.exe scripts\smoke_compose.py
```

The script checks both configured and running-container environment values before making HTTP requests. It accepts no remote URL, ignores HTTP proxy variables and refuses redirects.
It checks frontend deep-link serving, health/readiness, unauthorized alert rejection and admin login. It then creates one local trap and inserts a labelled synthetic alert without opening a trap URL.
It **replaces the local database and backend containers**, retaining their named volumes, and verifies both records and the existing admin session survive. Finally it deletes only its own fixture.
Expect:

```text
PASS: frontend, readiness, admin protection and trap/alert persistence across container replacement.
Local synthetic data was removed. No trap links or notifications were triggered.
```

This briefly interrupts the local API. If interrupted or a container cannot restart, the synthetic row may remain; inspect the local stack before retrying.
This does not verify notification delivery, browser interactivity, production hosting, or off-site recovery.

CI's `compose` job builds the same images and runs the same smoke check on a disposable Linux runner.

## Stop and troubleshoot

```powershell
docker compose -f compose.yaml stop
# Resume the same containers:
docker compose -f compose.yaml up --detach --wait --wait-timeout 180
# Or remove containers/network while keeping the database volumes:
docker compose -f compose.yaml down
```

Do not add `--volumes` to local shutdown commands when you want to keep records. No reset or volume deletion is needed for normal updates.

For failures, use `docker compose -f compose.yaml ps --all` and `docker compose -f compose.yaml logs --tail 100`.
If ports are occupied, stop the other local development servers first. If Docker reports engine access denied, run the commands in your regular PowerShell with Docker Desktop running; installing Docker again is not the first step.

## Validation record

December 1, 2026: Compose configuration parsing, local database URL/driver validation, smoke-script guard tests and source checks were performed locally; see [remaining work](../../notes.md) for completion status.
The agent session cannot access Docker Desktop's engine or write Git metadata. The operator subsequently ran `scripts/smoke_compose.py` in regular PowerShell and supplied its successful output: frontend serving, readiness, admin protection and trap/alert persistence across container replacement passed, and the synthetic records were removed. This is operator-supplied local runtime evidence; it does not claim an independent agent-side Docker run or browser walkthrough.

December 2, 2026: [PR #12](https://github.com/Ayaan1911/Eidolon/pull/12) is confirmed merged at `36ff629`. All five jobs in the [post-merge workflow](https://github.com/Ayaan1911/Eidolon/actions/runs/46706572985) passed, including the actual image build, stack startup and smoke/persistence check on Linux. Phase 1 publication is complete.

Notification delivery uses a separate, manually started [rehearsal](notification-rehearsal.md); normal development and CI continue with notifications disabled.
