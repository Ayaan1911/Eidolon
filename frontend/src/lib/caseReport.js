// Explicit report fields only: never serialize a finding's raw object, session or decoy state.
const SOURCES = { breach: "Email exposure", photo: "Photo metadata", secret: "Repository scan" }
const SEVERITIES = new Set(["critical", "high", "medium", "low", "none"])
const text = (value) => typeof value === "string" ? value : ""
const strings = (value) => Array.isArray(value) ? value.filter((item) => typeof item === "string") : []
const count = (value) => Number.isSafeInteger(value) && value >= 0 ? value : null

function actionsFor(type, kind) {
  if (kind === "coverage_warning") return [
    "Review the coverage warning before interpreting the results.",
    "Inspect omitted repositories, files or long lines separately; retrying alone does not remove fixed scan limits.",
  ]
  if (kind === "information") return ["Treat this as a limited observation, not proof that no exposure exists."]
  if (type === "secret") return [
    "Determine whether the match is a real credential or a documented placeholder. Do not test it against a service.",
    "If it is real, rotate or revoke it at its provider and review its permissions and access logs.",
    "Remove real exposed values from current files and review repository history. Deleting a file alone does not revoke a credential.",
    "Place decoys only in systems you control, after addressing the real credential.",
  ]
  if (type === "breach") return [
    "Change any affected or reused password and enable multi-factor authentication where available.",
    "Review the affected account's sessions and recovery settings; breach metadata does not verify a current password.",
  ]
  if (type === "photo") return [
    "Remove sensitive EXIF metadata from a copy before sharing, then check that copy again.",
    "Review whether the location, device or capture time is appropriate to disclose.",
  ]
  return ["Review this observation and its source before taking action."]
}

function evidenceFor(finding, kind) {
  const raw = finding.raw || {}
  if (kind === "coverage_warning") {
    return Object.fromEntries([
      ["reason", text(raw.incomplete_reason)],
      ...["repos_scanned", "files_scanned", "files_failed", "repos_failed", "trees_truncated", "skipped_long_lines"]
        .map((key) => [key, count(raw[key])]),
    ].filter(([, value]) => value !== null && value !== ""))
  }
  if (finding.type === "secret") {
    const masked = text(raw.masked_value)
    return {
      repository: text(raw.repo), file: text(raw.file), line: count(raw.line),
      credential_type: text(raw.type),
      // Unexpected unmasked values are excluded even if a provider changes its response.
      masked_value: /^(?:.{1,4}\.\.\..{1,4}|\*+)$/u.test(masked) ? masked : "[redacted]",
    }
  }
  if (finding.type === "breach") return {
    breach: text(raw.name), reported_date: text(raw.date), data_exposed: strings(raw.data_exposed),
  }
  if (finding.type === "photo") return {
    device: text(raw.device), captured_at: text(raw.captured_at),
    latitude: raw.has_location === true && typeof raw.latitude === "number" && Number.isFinite(raw.latitude) && Math.abs(raw.latitude) <= 90 ? raw.latitude : null,
    longitude: raw.has_location === true && typeof raw.longitude === "number" && Number.isFinite(raw.longitude) && Math.abs(raw.longitude) <= 180 ? raw.longitude : null,
  }
  return {}
}

export function buildCaseReport(findings, generatedAt = new Date()) {
  if (!Array.isArray(findings)) throw new Error("A report requires dossier entries.")
  const entries = findings.map((finding, index) => {
    const raw = finding.raw || {}
    const severity = text(finding.severity).toLowerCase()
    const warning = finding.type === "secret" && (raw.incomplete === true || count(raw.skipped_long_lines) > 0)
    const kind = warning ? "coverage_warning" : finding.empty || !SEVERITIES.has(severity) || severity === "none" ? "information" : "finding"
    return {
      number: index + 1, source: SOURCES[finding.type] || "Other observation", kind,
      severity: SEVERITIES.has(severity) ? severity : "unspecified",
      summary: text(finding.summary), evidence: evidenceFor(finding, kind),
      recommended_actions: actionsFor(finding.type, kind),
    }
  })
  return {
    schema_version: 1, product: "EIDOLON", generated_at: new Date(generatedAt).toISOString(),
    scope: "All entries currently held in this browser dossier, including entries hidden by a status filter. Generation time is not a scan timestamp.",
    counts: {
      entries: entries.length, findings: entries.filter((entry) => entry.kind === "finding").length,
      coverage_warnings: entries.filter((entry) => entry.kind === "coverage_warning").length,
      information: entries.filter((entry) => entry.kind === "information").length,
    },
    limitations: [
      "Repository checks are bounded and inspect selected files on public, non-fork default branches, not private repositories or commit history. Coverage warnings below describe observed omissions.",
      "No coverage warning does not establish complete coverage. No finding does not establish safety, and severity is not a measured risk score.",
      "Repository matches identify credential patterns; their validity and whether they are real values or placeholders have not been verified.",
      "This snapshot does not include password checks, Trap Lab alerts, current decoy deployment state, session tokens, decoy keys or raw provider/EXIF objects.",
      "Email addresses or photo locations shown in summaries and selected evidence may be included. Review this file before sharing it.",
    ],
    entries,
  }
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])

export function caseReportHtml(report) {
  const list = (items) => `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
  const counted = (number, singular, plural) => `${number} ${number === 1 ? singular : plural}`
  const sections = report.entries.map((entry) => {
    const evidence = Object.entries(entry.evidence).filter(([, value]) => value !== null && value !== "")
      .map(([key, value]) => `<dt>${escapeHtml(key.replaceAll("_", " "))}</dt><dd>${escapeHtml(Array.isArray(value) ? value.join(", ") : value)}</dd>`).join("")
    return `<article><p class="label">Entry ${entry.number} · ${escapeHtml(entry.source)} · ${escapeHtml(entry.kind.replaceAll("_", " "))} · ${escapeHtml(entry.severity)}</p>
<h2>${escapeHtml(entry.summary)}</h2>${evidence ? `<dl>${evidence}</dl>` : ""}<h3>Recommended actions</h3>${list(entry.recommended_actions)}</article>`
  }).join("\n")
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>EIDOLON case report</title>
<style>body{font:16px/1.6 system-ui,sans-serif;color:#202020;background:#fff;max-width:900px;margin:40px auto;padding:0 24px;overflow-wrap:anywhere}h1{font-size:32px;margin-bottom:0}h2{font-size:18px}h3{font-size:15px}.label{color:#555;font-size:13px}article{border-top:1px solid #bbb;margin-top:28px;padding-top:16px;break-inside:avoid}dl{display:grid;grid-template-columns:minmax(100px,160px) 1fr;gap:6px 16px}dt{color:#555}dd{margin:0}aside{background:#f3f1ed;padding:16px}li{margin:6px 0}@media(max-width:550px){dl{grid-template-columns:1fr}}@media print{body{margin:0;max-width:none;padding:0}aside{background:none;border:1px solid #bbb}}@page{size:A4;margin:16mm}</style></head>
<body><header><p class="label">EIDOLON · Case report</p><h1>Exposure findings and next steps</h1><p>Generated: ${escapeHtml(report.generated_at)}</p><p>${escapeHtml(report.scope)}</p>
<p>${counted(report.counts.findings, "finding", "findings")} · ${counted(report.counts.coverage_warnings, "coverage warning", "coverage warnings")} · ${counted(report.counts.information, "informational entry", "informational entries")}</p></header>
<aside><h2>Scope and limits</h2>${list(report.limitations)}</aside>${sections || "<p>No dossier entries were included.</p>"}
<footer><p class="label">Open offline for review. Use your browser's Print command to print or save as PDF.</p></footer></body></html>`
}

export function downloadCaseReport(report, format, { documentImpl = document, urlImpl = URL, schedule = setTimeout } = {}) {
  if (!["html", "json"].includes(format)) throw new Error("Unsupported report format.")
  const content = format === "html" ? caseReportHtml(report) : JSON.stringify(report, null, 2)
  const blob = new Blob([content], { type: format === "html" ? "text/html;charset=utf-8" : "application/json;charset=utf-8" })
  const url = urlImpl.createObjectURL(blob)
  const link = documentImpl.createElement("a")
  try {
    link.href = url
    link.download = `eidolon-case-report-${report.generated_at.replace(/[:.]/g, "-")}.${format}`
    link.hidden = true
    documentImpl.body.appendChild(link)
    link.click()
  } finally {
    link.remove()
    // Keep the object URL alive long enough for the browser to start the download.
    schedule(() => urlImpl.revokeObjectURL(url), 30000)
  }
}
