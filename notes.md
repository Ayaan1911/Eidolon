# Release checklist

Updated December 3, 2026. This is the current backlog; [learning notes](docs/learning/eidolon-notes.md) retain the historical implementation record.

- [x] Merge the reviewed hardening changes and synchronize the laptop.
- [x] Repair the local Python environment and run backend/frontend verification.
- [x] Deploy security headers and production API-doc restrictions; verify live responses.
- [x] Verify admin refresh/logout, unauthorized alert rejection, upload limits and partial scan reporting. Remove the CI-fixture false positive at its source.
- [x] Rehearse migration recovery on a Neon child branch and document safeguards. This covers the tested branch checkpoint; independent off-site backup/account-loss recovery and scheduled backups remain outside that result.
- [x] Rewrite setup/demo documentation and document the current threat model. PR #11 merged at `a0f1913`; all four post-merge CI jobs passed (independently checked December 1).
- [x] Verify end-to-end notification delivery in the local disposable test scope. On December 2 the operator confirmed both trap and decoy-key messages in the ntfy subscription, with cleanup/restoration reported successful. PR #13 merged at `2b250dc` and all five post-merge CI jobs passed. Production delivery remains unverified.
- [x] Add and validate Docker/Compose development packaging (historical roadmap Pass 6). Operator PowerShell smoke check passed December 1; PR #12 merged at `36ff629` and all five post-merge CI jobs passed, including the container build and persistence check.
- [x] Publish the selected downloadable case report feature and verify CI (historical roadmap Pass 10). PR #14 merged at `e22808e`; all five post-merge CI jobs independently verified. Final interaction/print checks are tracked in Phase 4.
- [x] Complete the scoped browser/keyboard walkthrough and responsive checks. Operator walkthrough confirmed; PR #15 merged, all six post-merge CI jobs passed, and the live homepage, Settings and empty Dossier were checked. Physical-phone and screen-reader behavior remain outside this evidence.

## Remaining phases

| Phase | Scope and completion evidence | Current status |
|---|---|---|
| 1 | Verify the merged baseline; add Docker/Compose development packaging; build images and demonstrate readiness, authentication and retained local trap/alert records after container replacement. | Complete. Operator smoke check passed; PR #12 and all five post-merge CI jobs verified. |
| 2 | Agree on a disposable notification test scope, then verify an actual received message through the intended flow. Record the result without publishing the topic or credentials. | Complete for the local scope: operator receipt confirmed; PR #13 merged and all five post-merge CI jobs passed. Production delivery remains unverified. |
| 3 | Select one differentiator and implement/test/document it, or explicitly record its deferral and the accepted release scope. | Complete: case reports merged in PR #14 at `e22808e`, with all five post-merge CI jobs passing. |
| 4 | Walk through Mirror, Dossier, Trap Lab and Settings on desktop/mobile and keyboard; record and fix concrete defects. | Complete for the recorded scope. PR #15 merged at `4962080`; all six post-merge CI jobs passed, including 56 browser scenarios and PDF printing. The revised homepage, Settings and empty Dossier are live. |
| 5 | Review the final diff, run appropriate checks, publish through the agreed release checkpoint, confirm live version/health and update the release record with limitations. | Complete for the recorded scope. PR #16 merged at `de72265`; all six post-merge jobs passed, including the clean dependency audit, 56 browser scenarios and PDF printing. Vercel and the new live bundle are verified; backend health/readiness return 200. |

### Phase 1 baseline and local work

- Phase 1 starting baseline: `a0f1913101bd3d5d7618578df4a5844a47ab6250`, merged [PR #11](https://github.com/Ayaan1911/Eidolon/pull/11).
- [Post-merge workflow](https://github.com/Ayaan1911/Eidolon/actions/runs/44139790569): backend 3.11, backend 3.14, PostgreSQL and frontend all succeeded.
- At the start of Phase 1, GitHub's commit comparison reported no file differences between the laptop's `f72a469` and that baseline merge. The operator subsequently published Phase 1 from `feat/local-docker-compose`; Git metadata writes remain denied in the agent session. The untracked audit is preserved.
- Local Docker CLI and Compose are installed. Docker engine access is denied in the agent session. The operator ran `scripts/smoke_compose.py` in regular PowerShell and supplied its successful output on December 1: frontend serving, readiness, admin protection and trap/alert persistence across container replacement passed; the synthetic records were removed. This is operator-supplied runtime evidence, not an independent agent-side Docker run or a full browser walkthrough.
- Local checks passed: 60 focused backend tests, four smoke-script guard tests, 12 frontend tests, backend/script lint, frontend lint (two existing warnings), production frontend build, Compose parsing, fixed-environment/loopback/socket-driver checks and scanner-fixture checks. The full backend suite was not rerun for this packaging-only change.
- [PR #12](https://github.com/Ayaan1911/Eidolon/pull/12) merged at `36ff6292e0a7142fd53e8d55a7484dc5643f25cd`. [Post-merge workflow](https://github.com/Ayaan1911/Eidolon/actions/runs/46706572985): backend 3.11/3.14, PostgreSQL, frontend and Compose all succeeded. The Compose job built the images, started the stack and passed the persistence smoke check. Independently checked December 2.
- See [local containers](docs/operations/local-containers.md) for the implementation, verification and shutdown commands.

### Phase 2 local delivery evidence

The [notification rehearsal](docs/operations/notification-rehearsal.md) uses the local stack and a fresh random ntfy topic. It requires SEND after subscribing, exercises a local trap visit and decoy-key verification, records operator receipt, removes its local fixture and restores notifications disabled. No real notification was sent during preparation or automated tests.

On December 2 the operator ran the helper in regular PowerShell and supplied a PASS result with successful test-record cleanup and notification-setting restoration. The operator then explicitly confirmed that both messages were visible in the ntfy subscription. This confirms local route-to-provider-to-subscription delivery, not production configuration or locked-device/OS delivery. The 10 new mocked rehearsal tests and four existing smoke-script tests passed locally, as did script lint. No topic names or tokens are recorded here.

[PR #13](https://github.com/Ayaan1911/Eidolon/pull/13) merged at `2b250dc028b99fc33a30b99ab92940e98dd2f7d1`. All five jobs in its [post-merge workflow](https://github.com/Ayaan1911/Eidolon/actions/runs/46768561555) succeeded: backend 3.11/3.14, PostgreSQL, frontend and Compose. Independently checked December 2.

### Phase 3 case reports

The user selected downloadable case reports with findings, scan limits and recommended actions. The [implementation](docs/operations/case-reports.md) adds offline printable HTML and matching JSON downloads to Dossier. Exports preserve all entries and coverage warnings regardless of the current filter, and use explicit evidence fields instead of raw provider objects. No backend or schema changes were made. Local validation: 23 frontend tests passed (11 new), lint passed with two pre-existing warnings, and production build passed. The operator supplied HTML/JSON exports; both contain matching evidence for one pattern finding and one coverage warning, with omission reasons/counters preserved. HTML singular/plural copy was fixed, and secret actions now distinguish real credentials from placeholders.

[PR #14](https://github.com/Ayaan1911/Eidolon/pull/14) merged at `e22808e9330fb2f3c5f1f5c607934a84fa64d1ce`. The connector initially returned stale results; the operator's Actions screenshot showed green CI #76 on main, and a fresh lookup independently confirmed all five jobs succeeded in [run 46949340572](https://github.com/Ayaan1911/Eidolon/actions/runs/46949340572).

### Phase 4 UI validation

The [browser audit](docs/operations/browser-verification.md) uses actual app components in an offline fixture page. Edge 158.0.4370.45 passed 14 scenarios at each of 320, 390, 768 and 1280 CSS-pixel widths, and printed the synthetic report to PDF. No external API or real notification/trap was contacted during the audit. The initial audit found System overflow at 320px, absent permanent field labels/skip navigation and unannounced filter state. Local fixes cover those issues, route focus/titles, result/error announcements and long-text wrapping. All 23 frontend tests and the production build pass; lint has only the two existing Fast Refresh warnings.

The operator confirmed the earlier local keyboard/responsive/report checks passed, then requested less UI clutter. The follow-up removes repeated design cards, token tables, a static changelog, decorative signal metrics and unmeasured system-status labels. The homepage now offers four tool shortcuts and a real session-dossier summary; Settings keeps working preferences and admin diagnostics. Export details are collapsible and successful checks link directly to Dossier. Coverage limits, data lifetime and sharing context remain explicit.

The operator published and merged [PR #15](https://github.com/Ayaan1911/Eidolon/pull/15) at `49620806c196c51770ea1a94cfe474d15d7f1d5b`. All six jobs in [post-merge CI](https://github.com/Ayaan1911/Eidolon/actions/runs/46974837802) passed, including the Windows browser audit. Live navigation through the homepage, Settings and empty Dossier showed the revised UI. Responsive iframe tests and programmatic focus checks do not prove physical-device or screen-reader behavior.

### Phase 5 release review

The [December 3 release record](docs/operations/release-verification-2026-12-03.md) separates merged code, CI and live checks. The production frontend serves the cleaned UI. Backend `/health` and `/ready` return 200 at `36ff629`; the backend directory and Render configuration are unchanged between that commit and the reviewed application checkpoint. Unauthenticated alert access returns 401, production API docs return 404, and expected response headers are present.

CI's npm output reported two affected packages. A fresh audit identified React Router advisories. The follow-up updates `react-router-dom` and its router dependency from 7.18.3 to 7.18.7 and adds `npm audit --audit-level=moderate` to frontend CI. Local clean-install audit reports zero vulnerabilities; all 23 frontend tests, lint and production build pass. [PR #16](https://github.com/Ayaan1911/Eidolon/pull/16) merged at `de72265e68e72a401281330da7920a484f9b8921`. All six jobs in [post-merge CI](https://github.com/Ayaan1911/Eidolon/actions/runs/47163240420) passed, including the dependency audit, all 56 browser scenarios and PDF printing. Both prior push and PR workflows also passed at the corrected runner commit `9fd2ec8`. Vercel reports successful deployment of the merged commit, and the live frontend serves `/assets/index-DlOoLiKt.js`, matching the merged CI build. Live health/readiness and security headers were rechecked. Phase 5 is complete for this recorded release scope. Production notification delivery remains unverified.

Independent off-site backup/account-loss recovery and scheduled backups remain outside the completed Neon branch rehearsal. They require separate implementation and evidence if added to the release scope.

See the [README](README.md), [threat model](docs/security/threat-model.md) and [database recovery runbook](docs/operations/database-recovery.md). Implementation, CI success and production verification are separate claims; do not turn this list into a percentage without defining the release scope.
