import { useMemo } from "react"
import { Link } from "react-router-dom"
import Cta from "../components/Cta"
import { useFindings } from "../context/FindingsContext"
import { buildCaseReport } from "../lib/caseReport"

const tools = [
  { to: "/email", name: "Email breach check", copy: "Look up known breaches involving your email address." },
  { to: "/password", name: "Password breach check", copy: "Check known password leaks. Only a hash prefix leaves your browser." },
  { to: "/photo", name: "Photo metadata check", copy: "Inspect a photo for location, device and capture-time metadata." },
  { to: "/repo", name: "GitHub secret scan", copy: "Find credential patterns in public repositories. Default branches only; scan limits apply." },
]

export default function Home() {
  const { findings } = useFindings()
  // Use the report's classifications so this summary agrees with the download.
  const counts = useMemo(() => buildCaseReport(findings).counts, [findings])

  return (
    <div>
      <header className="pt-8 sm:pt-12 pb-12 sm:pb-16 grid lg:grid-cols-[1.2fr_1fr] gap-10 lg:gap-16 items-center">
        <div>
          <h1 className="font-serif text-5xl sm:text-6xl text-fg tracking-tight leading-[1.05] mb-6">
            Your exposure,<br /><span className="italic">made legible.</span>
          </h1>
          <p className="text-base sm:text-lg text-fg-dim max-w-lg leading-relaxed mb-7">
            Check for exposed data, review the evidence and save your next steps in one dossier.
          </p>
          <Cta to="/email" variant="fill">Check your email <span aria-hidden="true">&rarr;</span></Cta>
        </div>

        <section aria-labelledby="session-title" className="border border-hairline bg-graphite p-6">
          <p className="text-xs text-fg-dim mb-3">This browser session</p>
          <h2 id="session-title" className="font-serif text-2xl text-fg mb-4">
            {counts.entries ? "Your dossier so far" : "Start your dossier"}
          </h2>
          {counts.entries ? (
            <dl className="divide-y divide-hairline mb-5">
              {[["Findings", counts.findings], ["Coverage warnings", counts.coverage_warnings], ["Informational entries", counts.information]].map(([label, count]) => (
                <div key={label} className="flex justify-between gap-4 py-2 text-sm">
                  <dt className="text-fg-dim">{label}</dt>
                  <dd className="font-mono text-fg">{count}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-fg-dim leading-relaxed mb-5">
              Run an email, photo or repository check. Results will appear here and in your dossier.
            </p>
          )}
          <Link to="/dossier" className="text-sm text-fg underline underline-offset-4">
            {counts.entries ? "Review entries & download report" : "Open dossier"} <span aria-hidden="true">&rarr;</span>
          </Link>
          <p className="text-xs text-fg-dim leading-relaxed mt-4">
            Dossier entries reset on refresh. Download a report to keep them. Password checks stay off the dossier.
          </p>
        </section>
      </header>

      <section aria-labelledby="checks-title" className="border-t border-hairline pt-8">
        <h2 id="checks-title" className="font-serif text-2xl text-fg mb-5">Choose a check</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          {tools.map((tool) => (
            <Link key={tool.to} to={tool.to} className="group border border-hairline bg-graphite p-5 hover:border-edge transition-colors">
              <div className="flex justify-between items-start gap-4 mb-2">
                <h3 className="text-base text-fg group-hover:text-beacon">{tool.name}</h3>
                <span aria-hidden="true" className="text-fg-dim">&rarr;</span>
              </div>
              <p className="text-sm text-fg-dim leading-relaxed">{tool.copy}</p>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="traps-title" className="mt-8 border-t border-hairline pt-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="max-w-xl">
          <h2 id="traps-title" className="font-serif text-2xl text-fg mb-2">Deception tools</h2>
          <p className="text-sm text-fg-dim leading-relaxed">
            Create decoy links and inspect visit alerts in Trap Lab. Try the demo, or sign in as an admin to deploy.
          </p>
        </div>
        <Cta to="/trap-lab" className="self-start sm:shrink-0">Open Trap Lab <span aria-hidden="true">&rarr;</span></Cta>
      </section>
    </div>
  )
}
