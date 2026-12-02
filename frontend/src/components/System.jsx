import { useState } from "react"
import ClientIpCheck from "./ClientIpCheck"
import { getAdminToken } from "../lib/adminAuth"
import { getReduceMotion, setReduceMotion, getDefaultDossierFilter, setDefaultDossierFilter } from "../lib/prefs"

const filterOptions = [
  { key: "all", label: "All" },
  { key: "escalated", label: "Escalated" },
  { key: "active", label: "Active" },
  { key: "contained", label: "Contained" },
]

export default function System() {
  const [reduceMotion, setReduceMotionState] = useState(getReduceMotion)
  const [defaultFilter, setDefaultFilterState] = useState(getDefaultDossierFilter)
  const [isAdmin] = useState(() => getAdminToken() !== null)

  function toggleMotion() {
    const next = !reduceMotion
    setReduceMotion(next)
    setReduceMotionState(next)
  }

  function chooseFilter(key) {
    setDefaultDossierFilter(key)
    setDefaultFilterState(key)
  }

  return (
    <div className="max-w-2xl">
      <section aria-label="Preferences" className="border border-hairline bg-graphite divide-y divide-hairline">
        <div className="p-5">
          <label className="flex items-center gap-3 text-sm text-fg cursor-pointer">
            <input type="checkbox" checked={reduceMotion} onChange={toggleMotion}
              className="h-4 w-4 accent-beacon border border-hairline" />
            Reduce motion
          </label>
          <p className="text-sm text-fg-dim mt-2">Limit interface animations.</p>
        </div>
        <div className="p-5">
          <p id="default-filter-label" className="text-sm text-fg mb-3">Default dossier filter</p>
          <div role="group" aria-labelledby="default-filter-label" className="flex flex-wrap gap-2">
            {filterOptions.map((filter) => {
              const active = defaultFilter === filter.key
              return (
                <button key={filter.key} type="button" aria-pressed={active} onClick={() => chooseFilter(filter.key)}
                  className={`border border-hairline px-3 py-2 text-sm transition-colors ${active ? "bg-beacon text-on-beacon" : "text-fg-dim hover:text-fg"}`}>
                  {filter.label}
                </button>
              )
            })}
          </div>
        </div>
      </section>
      <p className="mt-4 text-xs text-fg-dim">Preferences are saved in this browser.</p>
      {isAdmin && <ClientIpCheck />}
    </div>
  )
}
