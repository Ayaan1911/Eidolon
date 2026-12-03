# Phase 4 browser and accessibility checks

## Implementation

The audit found System's settings overflowing at a 320px viewport (355px of content against 305px available after the scrollbar), missing permanent Email/Repo field labels, missing skip navigation, and filters without an announced selected state.

The merged fixes add:

- Permanent labels for Email, Repo, Password and Trap name inputs, plus busy/disabled states during requests.
- A skip-to-main link, programmatic focus on main content after route changes, and route-specific document titles.
- `aria-pressed` on dossier/default-filter buttons, status announcements for completed checks and `role=alert` for errors.
- Wrapping Settings controls and long finding/error text at narrow widths.

The operator subsequently confirmed the local keyboard, responsive-layout and report checks worked, then requested removal of unnecessary UI content. The follow-up cleanup removes the repeated design-system grids, CSS-token showcase, static design changelog, decorative signal field and unmeasured “All systems quiet” labels. The homepage now provides four check shortcuts, a real browser-session dossier summary and a Trap Lab link. Settings (`/system`, preserved for existing links) retains preferences and the admin-only IP diagnostic. Tool introductions, export explanations and the footer are shorter; result messages link directly to Dossier. Coverage limits, refresh behavior and export-sharing information remain visible where relevant.

No backend routes, database schema or production settings changed. The browser test code is separate from the application entry point and excluded by Docker's existing context allowlist.

## Repeatable Windows browser audit

With frontend dependencies already installed, from PowerShell 7 (`pwsh`):

```powershell
cd D:\Projects\Eidolon\frontend
.\browser-tests\audit.ps1
```

`npm run test:browser` is a Windows convenience command using PowerShell 7 for the same script. The legacy Windows PowerShell 5 host rejected script execution in the agent environment; no execution-policy change or bypass is used. Set `EIDOLON_TEST_BROWSER` to an installed Edge/Chrome executable if it is not in one of the default locations.
The test-only `playwright-core` driver controls the already installed Edge/Chrome browser. No browser binary download or web server is required. The Windows CI job uses the runner's installed browser.

The Node/Vite preparation step builds an isolated IIFE test entry from the actual application components. A hidden, headless browser renders it at 320, 390, 768 and 1280 CSS-pixel iframe widths, with a 900px frame height. This avoids both a dev server and minimum native-window-width restrictions. The driver waits up to 30 seconds in wall-clock time for each page's final completion message. It validates the viewport width and all 14 scenario results before accepting that page. Browser startup and printing are bounded as well.

Every fetch is replaced with explicit fixture responses and the fixture page's content policy blocks native network connections. Unknown API destinations/routes throw. No production app, real credential, trap or notification endpoint is contacted. Browser background updates are disabled for its dedicated disposable test profile; the runner does not request disabling browser sandboxing.

Fourteen scenario groups run per width:

1. Landing/tool navigation and absence of horizontal overflow.
2. Skip navigation, route focus and input focus treatment.
3. Persistent Repo label and partial-scan warning.
4. Homepage summary matching actual findings, coverage warnings and informational entries.
5. A populated dossier containing a very long unbroken filename.
6. Selected-filter semantics.
7. JSON/HTML exports preserving all entries and warnings while filtering.
8. Email labels and announced provider errors.
9. Successful email results retaining earlier dossier entries across navigation.
10. Focusable photo picker and metadata result flow.
11. Labelled, masked, focusable password input. Hashing/prefix lookup is covered by the normal frontend tests, not this offline flow.
12. Demo trap interaction issuing no API request.
13. Fixture admin login, authenticated alerts and expiry returning to demo with the token cleared.
14. Settings layout, reduce motion and default dossier filter surviving navigation.

The exported synthetic HTML is then printed to PDF by the browser. The runner requires successful browser exit and a non-empty PDF header/file. This is a functional print test, not a human visual review of pagination.

Fresh test profiles, rendered pages, JSON results and the synthetic PDF are written under ignored `frontend/.browser-audit/` directories on the repository drive. These are reproducible diagnostic intermediates, not production evidence or files to commit. On failure, the runner preserves the DOM and error details there. It closes only its own browser contexts. The runner never deletes existing data or profiles. An incomplete run is a failure; partial results are not counted as a passed audit, and failing assertions are not retried or skipped.

## Evidence and limitations

December 3, 2026: after the UI cleanup, the complete `npm run test:browser` command passed using PowerShell 7.6.9 and Microsoft Edge **158.0.4370.45**. All 56 scenario groups passed across the four widths in one run, followed by successful printing of the synthetic report to a PDF. The 23 frontend tests also passed, and the production build passed with the documented HTTPS API origin. Browser/JS lint passed with only the two existing Fast Refresh component-export warnings.

PR #15 merged at `49620806c196c51770ea1a94cfe474d15d7f1d5b`. All six jobs in [post-merge CI](https://github.com/Ayaan1911/Eidolon/actions/runs/46974837802) passed: two backend Python versions, PostgreSQL, frontend, Compose and Windows browser verification. The Windows log records all 56 scenario passes and successful PDF printing. Phase 5's dependency-patch verification is tracked separately in the [release record](release-verification-2026-12-03.md).

The audit exercises actual DOM events, programmatic focus, computed layouts and mocked response flows. It does not synthesize trusted physical Tab/Enter key presses. It does not prove screen-reader speech, real iOS/Android touch behavior, Safari/Firefox behavior, external provider reliability, production notification delivery or visual print quality. The offline harness also uses system fallback fonts rather than fetching the production web fonts.

### CI completion failure in PR #16

At commit `962f306`, the six-job pull-request workflow passed, but the separate [push workflow](https://github.com/Ayaan1911/Eidolon/actions/runs/46976742608) failed in `browser-windows` with `Incomplete audit at 1280 px`. The initial status report checked only the successful PR workflow and missed that push failure. GitHub correctly displayed a red commit status.

The original runner used headless `--dump-dom` with a virtual-time budget. That captured a partially completed asynchronous report. The updated runner uses an explicit final-message wait over a local browser debugging pipe, keeps browser sandboxing enabled, and rejects missing completion, startup errors, wrong widths, missing scenarios or failed assertions. It retains the same 56 scenario checks and the print test. At corrected runner commit `9fd2ec8`, all six jobs passed in both [push CI](https://github.com/Ayaan1911/Eidolon/actions/runs/47150417584) and [PR CI](https://github.com/Ayaan1911/Eidolon/actions/runs/47150428718). Both browser logs record all 56 scenario passes and successful PDF printing. PR #16 then merged at `de72265`; all six [post-merge jobs](https://github.com/Ayaan1911/Eidolon/actions/runs/47163240420) passed as well. These CI observations validate the updated runner separately from local agent-host browser-launch limitations.

## Operator check and local preview

Before the content cleanup, the operator confirmed the requested local keyboard, responsive-layout and report checks passed. This is operator evidence, separate from the offline audit. The operator subsequently published and merged the cleanup in PR #15. A live browser walkthrough of the production homepage, Settings and empty Dossier confirmed the revised content, navigation and route titles on December 3. No exposure scan, admin sign-in, trap deployment or notification was triggered during that live walkthrough.

Rebuild/start the local stack from the repository root:

```powershell
docker compose -f compose.yaml up --build --detach --wait --wait-timeout 180
```

Open <http://localhost:5173> and check:

1. With the keyboard, Tab to **Skip to main content**, press Enter, then Tab through a form. Focus should be visible and move into the page. Use keyboard navigation to switch routes and verify the next Tab reaches the page's controls.
2. In Dossier, use Tab/Space or Enter on filters and report-download buttons. Confirm you can operate them without a mouse.
3. Use a 320px responsive viewport and check Settings/Dossier for sideways scrolling. The exported HTML's print preview should be readable without clipped evidence text.

The commands remain available to preview the latest cleanup. No production trap or notification interaction is needed.

See [case reports](case-reports.md), [local containers](local-containers.md) and [remaining phases](../../notes.md).
