# December 3 release verification

Reviewed application checkpoint: `49620806c196c51770ea1a94cfe474d15d7f1d5b`, merged [PR #15](https://github.com/Ayaan1911/Eidolon/pull/15). Dates in this record use India time; the live API checks were made on December 2 at approximately 21:32 UTC, December 3 at approximately 03:02 IST.

Status: the merged UI and its live baseline are verified. Phase 5 remains open for the dependency patch below, its merged CI and its production deployment. This is a dated release check, not continuous monitoring or a penetration-test certificate.

## Merged checkpoint and CI

All six jobs in [main CI run 46974837802](https://github.com/Ayaan1911/Eidolon/actions/runs/46974837802) succeeded: backend Python 3.11/3.14, PostgreSQL, frontend, Compose and Windows browser verification. The browser log records 14 scenarios at each of 320, 390, 768 and 1280 CSS-pixel widths, followed by successful PDF printing. These checks include real component layouts, filtered report retention and mocked admin expiry.

The diff from PR #14 to this checkpoint contains frontend, CI and documentation changes. No backend source, schema or Render configuration changed. The untracked laptop audit and browser-generated test profiles/reports are absent from the committed change list.

## Production observations

| Check | Observed result |
|---|---|
| Frontend `https://eidolon-khaki.vercel.app/` | HTTP 200. GitHub's Vercel status for `4962080` reports successful deployment. The served bundle is `/assets/index-Wta3PLLA.js`; it contains the new session summary and check launcher. |
| Live browser navigation | Homepage → Settings → empty Dossier → homepage works, with the revised content, route titles and main-content focus. A desktop screenshot confirms the cleaned layout. |
| Backend `/health` | HTTP 200, `status: ok`, commit `36ff629`. |
| Backend `/ready` | HTTP 200, `status: ready`, commit `36ff629`. This checks database/schema readiness, not external providers or notification delivery. |
| Unauthenticated `/api/traps/alerts` | HTTP 401 with `Unauthorized`. |
| `/docs`, `/redoc`, `/openapi.json` | HTTP 404. |
| Response headers | Frontend and backend responses include CSP, HSTS, nosniff, DENY framing, no-referrer and restrictive camera/microphone/geolocation permissions. Backend responses include request IDs. |

Backend origin: `https://eidolon-2515.onrender.com`. Render is on an older repository commit, but comparison of `36ff6292e0a7142fd53e8d55a7484dc5643f25cd` with the reviewed checkpoint shows no changes under `backend/` or to `render.yaml`. No backend redeployment or database migration was performed for this UI release. This comparison does not inspect hosting environment secrets or configuration history.

No production scan, photo upload, password check, admin login, trap creation/visit or notification was triggered in this review. The browser walkthrough used an empty session. Populated dossiers and downloads are covered by the offline audit and prior operator-supplied export/print checks.

## Dependency follow-up

Although CI passed, its npm install log reported two affected packages: high-severity `react-router` and moderate-severity `react-router-dom`. A fresh audit of the committed lockfile reproduced those reports. Underlying advisories:

- [GHSA-2rq8-3rm6-2w8f](https://github.com/advisories/GHSA-2rq8-3rm6-2w8f): server-rendering route discovery denial of service; patched in 7.18.5.
- [GHSA-qhgm-jj2j-75wj](https://github.com/advisories/GHSA-qhgm-jj2j-75wj): Framework-mode data deserialization prototype pollution; patched in 7.18.5.
- [GHSA-mjj8-rxh9-q8f5](https://github.com/advisories/GHSA-mjj8-rxh9-q8f5): unstable RSC redirect rendering XSS; patched in 7.18.4.

Eidolon uses Vite and a client-rendered declarative `BrowserRouter`. The cited affected server-rendering paths are absent from that setup; this review does not establish runtime exploitability. A patch update still removes the affected versions from the dependency tree.

The follow-up updates `react-router-dom` and its router dependency from 7.18.3 to 7.18.7. Frontend CI adds `npm audit --audit-level=moderate`, which fails for moderate-or-higher advisories and registry errors. No advisory exceptions, force upgrades or audit suppression are added.

Local follow-up checks on Node 24.22.3: clean install with scripts disabled, zero reported npm vulnerabilities, all 23 frontend tests passing, lint with the two existing Fast Refresh warnings, and the production build passing with the approved HTTPS API origin. CI will repeat checks on Node 22 and rerun the Windows browser/print audit.

### Browser-runner follow-up

For dependency-patch commit `962f306`, [PR CI run 46976766334](https://github.com/Ayaan1911/Eidolon/actions/runs/46976766334) passed all six jobs, but [push CI run 46976742608](https://github.com/Ayaan1911/Eidolon/actions/runs/46976742608) failed because the browser audit captured an incomplete report at 1280 px. The earlier status report missed the separate push failure. The updated runner waits for explicit completion instead of a timed DOM snapshot and still fails missing, incomplete or unsuccessful scenarios. A test-only `playwright-core` dependency drives the installed browser without downloading a browser or disabling its sandbox. Recheck both workflows before merging.

Local validation of this runner revision passed the 23 frontend tests, lint (the two existing warnings), dependency audit (zero reported vulnerabilities) and production build. Browser automation could not start in the restricted agent host, so those local checks do not establish that the new runner passed. Its Windows CI results are the required runtime evidence.

## Remaining release steps and limits

1. Merge the dependency follow-up after all six CI jobs pass.
2. Verify its post-merge CI and Vercel deployment, then confirm the new live UI bundle. Update this record with that checkpoint before declaring Phase 5 complete.

Production notification delivery remains unverified; only the disposable local rehearsal is confirmed. Physical iOS/Android behavior, screen-reader speech, Safari/Firefox, independent off-site recovery and scheduled backups remain outside the recorded scope. The npm audit is a point-in-time database lookup and cannot prove the absence of undisclosed vulnerabilities.
