# Remaining release work

Updated December 1, 2026. This is the current backlog; [learning notes](docs/learning/eidolon-notes.md) retain the historical implementation record.

- [x] Merge the reviewed hardening changes and synchronize the laptop.
- [x] Repair the local Python environment and run backend/frontend verification.
- [x] Deploy security headers and production API-doc restrictions; verify live responses.
- [x] Verify admin refresh/logout, unauthorized alert rejection, upload limits and partial scan reporting. Remove the CI-fixture false positive at its source.
- [x] Rehearse migration recovery on a Neon child branch and document safeguards. This covers the tested branch checkpoint; independent off-site backup/account-loss recovery and scheduled backups remain outside that result.
- [x] Rewrite setup/demo documentation and document the current threat model. PR #11 merged at `a0f1913`; all four post-merge CI jobs passed (independently checked December 1).
- [ ] Verify current end-to-end notification delivery in an agreed test scope. A stored visit does not prove a push arrived.
- [x] Add and validate Docker/Compose development packaging locally (historical roadmap Pass 6). Operator PowerShell smoke check passed December 1; publication and the new CI job remain pending.
- [ ] Choose and implement the differentiator, or explicitly defer it with a documented release scope (historical roadmap Pass 10).
- [ ] Complete the final browser/mobile/keyboard accessibility walkthrough and record any fixes.

## Remaining phases

| Phase | Scope and completion evidence | Current status |
|---|---|---|
| 1 | Verify the merged baseline; add Docker/Compose development packaging; build images and demonstrate readiness, authentication and retained local trap/alert records after container replacement. | Implementation and local validation complete. Operator PowerShell smoke check passed December 1. Publication and the new CI job remain pending. |
| 2 | Agree on a disposable notification test scope, then verify an actual received message through the intended flow. Record the result without publishing the topic or credentials. | Pending; no production trap or notification is authorized by the local packaging work. |
| 3 | Select one differentiator and implement/test/document it, or explicitly record its deferral and the accepted release scope. | Decision pending; no extra feature is silently included. |
| 4 | Walk through Mirror, Dossier, Trap Lab and System on desktop/mobile and keyboard; record and fix concrete defects. | Pending. |
| 5 | Review the final diff, run appropriate checks, publish through the agreed release checkpoint, confirm live version/health and update the release record with limitations. | Pending; implementation, merge, CI and deployment are separate gates. |

### Phase 1 baseline and local work

- GitHub main: `a0f1913101bd3d5d7618578df4a5844a47ab6250`, merged [PR #11](https://github.com/Ayaan1911/Eidolon/pull/11).
- [Post-merge workflow](https://github.com/Ayaan1911/Eidolon/actions/runs/44139790569): backend 3.11, backend 3.14, PostgreSQL and frontend all succeeded.
- GitHub's commit comparison reports no file differences between the laptop's `f72a469` and that merge. The laptop remains on `docs/readme-threat-model`; Git metadata writes are denied in the agent session. Its untracked audit is preserved.
- Local Docker CLI and Compose are installed. Docker engine access is denied in the agent session. The operator ran `scripts/smoke_compose.py` in regular PowerShell and supplied its successful output on December 1: frontend serving, readiness, admin protection and trap/alert persistence across container replacement passed; the synthetic records were removed. This is operator-supplied runtime evidence, not an independent agent-side Docker run or a full browser walkthrough.
- Local checks passed: 60 focused backend tests, four smoke-script guard tests, 12 frontend tests, backend/script lint, frontend lint (two existing warnings), production frontend build, Compose parsing, fixed-environment/loopback/socket-driver checks and scanner-fixture checks. The full backend suite was not rerun for this packaging-only change.
- See [local containers](docs/operations/local-containers.md) for the implementation, verification and shutdown commands. Merge and the new container CI job must still be confirmed before Phase 1 publication is complete.

Independent off-site backup/account-loss recovery and scheduled backups remain outside the completed Neon branch rehearsal. They require separate implementation and evidence if added to the release scope.

See the [README](README.md), [threat model](docs/security/threat-model.md) and [database recovery runbook](docs/operations/database-recovery.md). Implementation, CI success and production verification are separate claims; do not turn this list into a percentage without defining the release scope.
