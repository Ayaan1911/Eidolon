# Downloadable case reports

Phase 3's selected feature is a portable dossier report with findings, coverage warnings, selected evidence and recommended actions.
The implementation and exported-artifact checks are complete. PR #14 merged at `e22808e`, and all five post-merge CI jobs passed. The final browser/mobile/keyboard walkthrough, including print preview, remains Phase 4 work.

## Use

1. Run Email, Photo or Repo checks on a local instance, then open **Dossier**.
2. Under **Save your case report**, choose **Download HTML** or **Download JSON**.
3. Review the downloaded file before sharing it. It may contain the email addresses, repository paths or photo locations already shown in the dossier.

HTML opens offline with a printable layout. Use the browser's Print command to print it or save as PDF. JSON contains the same report data for structured review.
Both formats include **all current dossier entries**, even if a status filter hides some on screen. Empty dossiers do not offer downloads. Export requests do not call a backend or external service.

## Scope and data handling

The report is a snapshot of browser memory; it does not add persistent dossier storage or an import/restore function. A browser reload still resets the live dossier. A saved report can be read afterward independently.
The generation time is labelled as generation time, not the time each scan happened. Repeated checks can produce repeated entries; the report preserves what is in the dossier rather than claiming a deduplicated investigation history.

Each entry contains source, severity, summary, an observation type, selected source evidence and recommended actions. Coverage warnings remain a separate type with their omission reason and available counters. Informational empty results do not count as actionable findings. No absence-of-warning state is treated as proof of full coverage or safety. Repository matches identify patterns, not verified live credentials; recommended actions begin by distinguishing actual credentials from documented placeholders without testing them against a service.

The serializer uses an explicit field list. It excludes full raw responses, raw EXIF objects, session tokens, passwords, decoy keys and trap URLs/deployment state. Secret evidence is kept only in the expected masked shape; unexpected unmasked values are replaced with `[redacted]`.
The report does not fetch current alerts or represent Trap Lab history, password checks, remediation completion or notification delivery.

Downloaded HTML escapes every string that comes from a finding. Evidence is plain text, not clickable URLs, and the file has a restrictive meta content policy, no scripts, no remote images, no remote fonts and no other external dependencies. JSON is data rather than executable markup.
The report is not encrypted or signed and must be handled according to the sensitivity of its contents. Deleting or reloading the app does not delete files already downloaded.

JSON schema version 1 has `schema_version`, `product`, `generated_at`, `scope`, `counts`, `limitations` and `entries` fields. The exported counts distinguish findings, coverage warnings and information; the dossier's UI status labels are not assertions of containment in the report.

## Verification

The frontend suite includes report cases for partial/empty scans, skipped lines, retained actionable findings, excluded sensitive fields, unexpected unmasked values, invalid coordinates, HTML injection, all-entry scope, download URL cleanup and accessible export controls. The existing tests also continue to verify production CSP/build-origin restrictions.

December 2, 2026: 23 frontend tests passed (11 new report tests), frontend lint passed with the two existing Fast Refresh warnings, and the Vite 8.3.7 production build passed. No backend code or schema changed, so no database migration is required.

The operator supplied HTML and JSON exports for inspection. Both held one repository-pattern finding and one coverage warning, with matching evidence, counters, omission reasons and actions. The timestamps differed by two seconds, consistent with separate download clicks. JSON schema version 1 and the HTML's no-script/offline policy were present. A singular/plural wording issue in the HTML was corrected with a regression test; actions now explicitly distinguish credential patterns from verified live credentials. Print preview, mobile/keyboard interactions and a manual filter-switch walkthrough remain Phase 4 checks, not observations claimed from these files.

Phase 4's offline browser audit subsequently verified filtered JSON/HTML export retention across four widths and printed the synthetic HTML to PDF. The operator confirmed the local walkthrough passed. A later UI cleanup shortened the export panel and placed format/scope details in an expandable disclosure; the updated audit still passes. See the [browser verification record](browser-verification.md) for the local revision and publication status.

## Browser walkthrough (Phase 4)

With Docker Desktop running, from PowerShell:

```powershell
cd D:\Projects\Eidolon
docker compose -f compose.yaml up --build --detach --wait --wait-timeout 180
```

1. Open <http://localhost:5173>, run a Repo check for your own public account, and open **Dossier**. Do not deploy a trap during this check.
2. Change the status filter, then download both formats. Confirm the report includes all dossier entries rather than only the visible subset.
3. If the scan returned an incomplete/skipped-line warning, confirm the same warning remains in both downloads. A warning with zero findings must not become a clean result.
4. Open the HTML file. Check that evidence/actions are readable and use Ctrl+P to inspect the print preview. Check that JSON opens as structured data with schema version 1.
5. Confirm the live dossier still behaves normally. Report only pass/fail and any layout error; do not paste sensitive report contents.

See [remaining work](../../notes.md), [local Docker setup](local-containers.md) and [threat model](../security/threat-model.md).
