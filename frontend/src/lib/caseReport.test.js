import assert from "node:assert/strict"
import test from "node:test"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createServer } from "vite"
import { buildCaseReport, caseReportHtml, downloadCaseReport } from "./caseReport.js"
import { repoToFindings } from "./findings.js"

const TIME = "2026-12-02T00:00:00.000Z"
const secret = {
  type: "secret", severity: "High", summary: "Credential pattern in owner/repo at config.txt, line 7.",
  raw: { repo: "owner/repo", file: "config.txt", line: 7, type: "API key", masked_value: "abcd...wxyz" },
}

test("a partial scan keeps its warning, omitted counts, actions and real finding in the report", () => {
  const findings = repoToFindings("owner", {
    incomplete: true, incomplete_reason: "file limit reached (200 files per scan)", skipped_long_lines: 2,
    repos_scanned: 3, files_scanned: 200, files_failed: 1, total_findings: 1,
    results: [{ repo: "owner/repo", findings: [{ ...secret.raw, severity: "High" }] }],
  })
  const report = buildCaseReport(findings, TIME)
  assert.deepEqual(report.counts, { entries: 2, findings: 1, coverage_warnings: 1, information: 0 })
  assert.equal(report.entries[0].evidence.skipped_long_lines, 2)
  assert.equal(report.entries[0].evidence.files_scanned, 200)
  assert.match(report.entries[0].recommended_actions.join(" "), /retrying alone does not remove fixed scan limits/)
  assert.equal(report.entries[1].evidence.repository, "owner/repo")
  assert.match(report.entries[1].recommended_actions[0], /real credential or a documented placeholder/)
  assert.match(report.limitations.join(" "), /validity.*have not been verified/)
  assert.match(caseReportHtml(report), /file limit reached \(200 files per scan\)/)
})

test("HTML summary uses singular and plural counts correctly", () => {
  const report = buildCaseReport([secret, { type: "secret", empty: true, severity: "None", summary: "Coverage warning", raw: { incomplete: true } }], TIME)
  assert.match(caseReportHtml(report), /1 finding · 1 coverage warning · 0 informational entries/)
  const two = buildCaseReport([secret, secret, { type: "photo", severity: "None", summary: "No metadata" }], TIME)
  assert.match(caseReportHtml(two), /2 findings · 0 coverage warnings · 1 informational entry/)
})

test("interrupted empty scans remain coverage warnings rather than a clean result", () => {
  const findings = repoToFindings("owner", { incomplete: true, incomplete_reason: "quota", repos_scanned: 0, total_findings: 0, results: [] })
  const report = buildCaseReport(findings, TIME)
  assert.equal(report.counts.findings, 0)
  assert.equal(report.counts.coverage_warnings, 1)
  assert.match(report.limitations.join(" "), /No finding does not establish safety/)
  assert.doesNotMatch(report.entries[0].recommended_actions.join(" "), /Rotate/)
})

test("skipped lines alone remain a warning and complete empty observations remain informational", () => {
  const base = { repos_scanned: 1, total_findings: 0, results: [], incomplete: false }
  const skipped = buildCaseReport(repoToFindings("owner", { ...base, skipped_long_lines: 1 }), TIME)
  assert.equal(skipped.entries[0].kind, "coverage_warning")
  const empty = buildCaseReport(repoToFindings("owner", base), TIME)
  assert.equal(empty.entries[0].kind, "information")
  assert.equal(empty.counts.findings, 0)
  assert.match(empty.limitations[1], /does not establish complete coverage/)
})

test("explicit fields exclude tokens, trap URLs, raw EXIF and nested provider results", () => {
  const report = buildCaseReport([
    { ...secret, token: "SESSION-DO-NOT-EXPORT", raw: { ...secret.raw, password: "PASSWORD-DO-NOT-EXPORT", token: "DECOY-DO-NOT-EXPORT", trap: { trap_url: "TRAP-URL-DO-NOT-EXPORT" } } },
    { type: "photo", severity: "Low", summary: "Device metadata present", raw: { device: "Sample camera", exif: { UserComment: "EXIF-DO-NOT-EXPORT" } } },
    { type: "secret", empty: true, severity: "None", summary: "Scan stopped", raw: { incomplete: true, results: [{ value: "PROVIDER-DO-NOT-EXPORT" }] } },
  ], TIME)
  assert.doesNotMatch(JSON.stringify(report), /DO-NOT-EXPORT/)
  assert.doesNotMatch(caseReportHtml(report), /DO-NOT-EXPORT/)
  assert.equal(report.entries[1].evidence.device, "Sample camera")
  assert.equal(report.entries[0].evidence.masked_value, "abcd...wxyz")
})

test("unexpected unmasked secrets are redacted and invalid photo coordinates are omitted", () => {
  const report = buildCaseReport([
    { ...secret, raw: { ...secret.raw, masked_value: "credential-must-not-export" } },
    { type: "photo", severity: "High", summary: "Photo observation", raw: { has_location: true, latitude: Infinity, longitude: 181 } },
  ], TIME)
  assert.equal(report.entries[0].evidence.masked_value, "[redacted]")
  assert.doesNotMatch(JSON.stringify(report), /credential-must-not-export/)
  assert.equal(report.entries[1].evidence.latitude, null)
  assert.equal(report.entries[1].evidence.longitude, null)
})

test("untrusted summary and evidence are inert escaped text in offline HTML", () => {
  const report = buildCaseReport([{ ...secret,
    summary: '</h2><script>alert("x")</script><svg onload="alert(1)">',
    raw: { ...secret.raw, file: '</dd><img src="https://attacker.invalid/pixel" onerror="alert(1)">' },
  }], TIME)
  const html = caseReportHtml(report)
  assert.doesNotMatch(html, /<script|<svg|<img|<iframe/i)
  assert.match(html, /&lt;script&gt;/)
  assert.match(html, /&lt;img src=&quot;/)
  assert.match(html, /default-src 'none'/)
  assert.doesNotMatch(html, /href=/)
})

test("all supplied entries are exported without mutating source data or inventing scan times", () => {
  const findings = [secret, { type: "breach", severity: "Low", summary: "Breach metadata", raw: { name: "Sample", data_exposed: ["Email"] } }]
  const before = JSON.stringify(findings)
  const report = buildCaseReport(findings, TIME)
  assert.equal(report.generated_at, TIME)
  assert.equal(report.entries.length, 2)
  assert.equal(JSON.stringify(findings), before)
  assert.match(report.scope, /hidden by a status filter/)
  assert.match(report.scope, /not a scan timestamp/)
  assert.equal(report.entries[1].recommended_actions.length, 2)
  assert.ok(!("scanned_at" in report))
})

function downloadEnvironment(click = () => {}) {
  const state = { removed: false, revoked: false }
  const link = { click, remove() { state.removed = true } }
  const env = {
    documentImpl: { createElement: () => link, body: { appendChild() {} } },
    urlImpl: { createObjectURL(blob) { state.blob = blob; return "blob:local-report" }, revokeObjectURL() { state.revoked = true } },
    schedule(callback) { state.release = callback },
  }
  return { state, link, env }
}

test("JSON download contains the safe report and releases its temporary URL", async () => {
  const report = buildCaseReport([secret], TIME)
  const { state, link, env } = downloadEnvironment()
  downloadCaseReport(report, "json", env)
  assert.deepEqual(JSON.parse(await state.blob.text()), report)
  assert.equal(state.blob.type, "application/json;charset=utf-8")
  assert.match(link.download, /^eidolon-case-report-[\dTZ-]+\.json$/)
  assert.equal(state.removed, true)
  assert.equal(state.revoked, false)
  state.release()
  assert.equal(state.revoked, true)
})

test("download failures still remove the temporary link and release its URL", () => {
  const { state, env } = downloadEnvironment(() => { throw new Error("blocked") })
  assert.throws(() => downloadCaseReport(buildCaseReport([secret], TIME), "html", env), /blocked/)
  assert.equal(state.removed, true)
  state.release()
  assert.equal(state.revoked, true)
})

test("the report export controls are labelled and disabled when there is no data", async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: "custom", logLevel: "silent" })
  try {
    const { default: CaseReportExport } = await vite.ssrLoadModule("/src/components/CaseReportExport.jsx")
    const html = renderToStaticMarkup(React.createElement(CaseReportExport, { findings: [] }))
    assert.match(html, /aria-labelledby="case-report-title"/)
    assert.equal((html.match(/disabled=""/g) || []).length, 2)
    assert.match(html, /Download HTML/)
    assert.match(html, /Download JSON/)
    assert.match(html, /Review before sharing/)
  } finally {
    await vite.close()
  }
})
