import { useState } from "react"
import { buildCaseReport, downloadCaseReport } from "../lib/caseReport"

export default function CaseReportExport({ findings }) {
  const [notice, setNotice] = useState("")
  const [error, setError] = useState(false)

  function download(format) {
    setNotice("")
    setError(false)
    try {
      downloadCaseReport(buildCaseReport(findings), format)
      setNotice(`${format.toUpperCase()} download requested. Review the file before sharing it.`)
    } catch {
      setError(true)
    }
  }

  return (
    <section aria-labelledby="case-report-title" className="border border-hairline bg-graphite p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 max-w-2xl">
          <h2 id="case-report-title" className="text-base text-fg">Save your case report</h2>
          <p className="mt-1 text-sm text-fg-dim">
            Export all {findings.length} dossier entries, including coverage warnings and entries hidden by the current filter.
            HTML opens offline and can be printed or saved as PDF; JSON contains the same report as structured data.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-fg-dim">
            Includes email addresses or photo locations shown in this dossier. Review before sharing.
            Password checks, decoy keys and Trap Lab alerts are excluded.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {["html", "json"].map((format) => (
            <button key={format} type="button" disabled={findings.length === 0} onClick={() => download(format)}
              className="border border-hairline px-3 py-2 text-sm text-fg hover:border-edge disabled:opacity-50">
              Download {format.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {notice && <p role="status" className="mt-3 text-sm text-fg-dim">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-fg">The report download could not start. Try again in this browser.</p>}
    </section>
  )
}
