// Test-only entry point, never imported by the application or copied into Docker images.
import React from "react"
import { createRoot } from "react-dom/client"
import { flushSync } from "react-dom"
import { MemoryRouter } from "react-router-dom"
import App from "../src/App"
import "../src/index.css"

const results = []
const requests = []
const downloads = []
const blobs = new Map()
let emailFails = true
let expireAdmin = false
const adminToken = `eidolon_admin_${Math.floor(Date.now() / 1000) + 3600}.fixture-signature`
const rootText = () => document.getElementById("root").textContent

const reply = (data, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => structuredClone(data) })
window.fetch = async (url, options = {}) => {
  const target = new URL(String(url))
  requests.push({ host: target.hostname, path: target.pathname, method: options.method || "GET" })
  if (target.hostname !== "audit.example.invalid") throw new Error("Audit blocked an unexpected network destination")
  if (target.pathname === "/api/exposure/repos") return reply({
    repos_scanned: 1, files_scanned: 200, total_findings: 1, incomplete: true,
    incomplete_reason: "file limit reached (200 files per scan); later files were not scanned", skipped_long_lines: 2,
    results: [{ repo: "audit-user/example", findings: [{ id: "fixture-finding", severity: "High", type: "API key", line: 7,
      file: "config/" + "x".repeat(180) + ".txt", masked_value: "abcd...wxyz" }] }],
  })
  if (target.pathname === "/api/exposure/email") return emailFails ? reply({ detail: "Fixture provider unavailable" }, 502) : reply({
    total_breaches: 1, breaches: [{ name: "Fixture breach", date: "2024-01-01", severity: "High", data_exposed: ["Email address"] }],
  })
  if (target.pathname === "/api/exposure/photo") return reply({ has_location: true, latitude: 12.9, longitude: 77.6, device: "Fixture camera", captured_at: "2026:01:01 10:00:00" })
  if (target.pathname === "/api/admin/login") return reply({ token: adminToken, expires_at: Date.now() / 1000 + 3600 })
  if (target.pathname === "/api/traps/alerts") return expireAdmin || options.headers?.Authorization !== `Bearer ${adminToken}`
    ? reply({ detail: "Unauthorized" }, 401)
    : reply([{ id: 1, trap_id: "fixture", ip: "192.0.2.20", location: "Fixture place", isp: "Fixture network", browser: "FixtureBrowser", os: "FixtureOS", timestamp: "2026-01-01T00:00:00Z" }])
  throw new Error("Audit blocked an unhandled API request")
}

const originalObjectUrl = URL.createObjectURL.bind(URL)
URL.createObjectURL = (blob) => {
  const url = originalObjectUrl(blob)
  blobs.set(url, blob)
  return url
}
const originalClick = HTMLAnchorElement.prototype.click
HTMLAnchorElement.prototype.click = function () {
  if (this.download) downloads.push({ filename: this.download, blob: blobs.get(this.href) })
  else originalClick.call(this)
}

const assert = (condition, message) => { if (!condition) throw new Error(message) }
// Yield a browser task so React Router transitions and effects can commit.
// Native networking is blocked by CSP and every fetch is a fixture response.
async function pause() {
  await new Promise((resolve) => setTimeout(resolve, 0))
}
async function until(check, message) {
  for (let attempt = 0; attempt < 120; attempt++) { if (check()) return; await pause() }
  throw new Error(message)
}
async function check(name, operation) {
  try { await operation(); results.push({ name, pass: true }) }
  catch (error) { results.push({ name, pass: false, error: error.message }) }
  parent.postMessage({ kind: "eidolon-audit", width: innerWidth, complete: false, results }, "*")
}
const buttons = () => [...document.querySelectorAll("button")]
const button = (label) => buttons().find((item) => item.textContent.trim() === label)
async function fill(element, value) {
  assert(element, "Missing input")
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(element, value)
  element.dispatchEvent(new Event("input", { bubbles: true }))
  await pause()
}
async function go(path, heading) {
  const previous = document.querySelector("h1")?.textContent
  const link = document.querySelector(`nav a[href="${path}"]`)
  assert(link, "Missing route link: " + path)
  link.click()
  await until(() => heading ? document.querySelector("h1")?.textContent === heading : document.querySelector("h1")?.textContent !== previous, "Route did not render: " + path)
  await pause()
}
function noOverflow(route) {
  const width = document.documentElement.clientWidth
  assert(document.documentElement.scrollWidth <= width + 1, `${route}: horizontal overflow (${document.documentElement.scrollWidth} > ${width})`)
}

flushSync(() => createRoot(document.getElementById("root")).render(<MemoryRouter initialEntries={["/repo"]}><App /></MemoryRouter>))

async function audit() {
  await until(() => button("Scan my repos"), "App did not mount")
  await check("navigation and route layouts", async () => {
    await go("/", null)
    noOverflow("landing page")
    assert(rootText().includes("Start your dossier"), "Empty session is not shown honestly")
    for (const path of ["/email", "/password", "/photo", "/repo"]) {
      assert(document.querySelector(`#main-content a[href="${path}"]`), `Home is missing the ${path} tool`)
    }
    for (const [path, heading] of [["/email", "Email breach check"], ["/password", "Password breach check"], ["/photo", "Photo metadata check"], ["/repo", "GitHub secret scan"], ["/dossier", "Dossier"], ["/trap-lab", "Trap Lab"], ["/system", "Settings"]]) {
      await go(path, heading)
      noOverflow(path)
    }
  })
  await check("skip navigation and route focus", async () => {
    const skip = document.querySelector('a[href="#main-content"]')
    assert(skip, "No skip-to-main link")
    await go("/repo", "GitHub secret scan")
    assert(document.activeElement === document.getElementById("main-content"), "Route change did not focus main content")
    const input = document.querySelector('input[type="text"]')
    input.focus()
    assert(document.activeElement === input, "Input cannot receive focus")
    assert(getComputedStyle(input).outlineStyle !== "none" || getComputedStyle(input).borderColor !== "rgb(42, 42, 46)", "No visible input focus treatment")
  })
  await go("/repo", "GitHub secret scan")
  await check("persistent input label and partial-scan warning", async () => {
    const input = document.querySelector('input[type="text"]')
    assert(input.labels.length > 0, "Repository input has no persistent label")
    await fill(input, "audit-user")
    button("Scan my repos").click()
    await until(() => rootText().includes("Scan incomplete:"), "Partial scan warning missing")
  })
  // Exercise the data flow even if an earlier accessibility assertion failed.
  if (!rootText().includes("Scan incomplete:")) {
    await fill(document.querySelector('input[type="text"]'), "audit-user")
    button("Scan my repos").click()
    await until(() => rootText().includes("Scan incomplete:"), "Fixture scan did not finish")
  }
  await check("home summary reflects real findings and coverage warnings", async () => {
    await go("/", null)
    await until(() => document.getElementById("session-title")?.textContent === "Your dossier so far", "Populated session summary missing")
    const section = document.getElementById("session-title").closest("section")
    for (const [label, count] of [["Findings", "1"], ["Coverage warnings", "1"], ["Informational entries", "0"]]) {
      const term = [...section.querySelectorAll("dt")].find((item) => item.textContent === label)
      assert(term?.nextElementSibling.textContent === count, `Incorrect home count for ${label}`)
    }
    noOverflow("populated home summary")
  })
  await go("/dossier", "Dossier")
  await check("populated dossier mobile layout", async () => { noOverflow("populated dossier") })
  await check("filter state and full JSON/HTML exports", async () => {
    const filter = buttons().find((item) => item.textContent.trim().startsWith("Escalated"))
    filter.click(); await pause()
    assert(filter.getAttribute("aria-pressed") === "true", "Selected filter is not exposed to assistive technology")
  })
  await check("report data, warning retention and printable HTML", async () => {
    button("Download JSON").click(); button("Download HTML").click(); await pause()
    const json = JSON.parse(await downloads.find((item) => item.filename.endsWith(".json")).blob.text())
    const html = await downloads.find((item) => item.filename.endsWith(".html")).blob.text()
    assert(json.counts.entries === 2 && json.counts.coverage_warnings === 1 && json.counts.findings === 1, "Export lost an entry hidden by the filter")
    assert(html.includes("file limit reached") && html.includes("@media print"), "HTML lost warning or print rules")
    assert(!/<script|<iframe|<img/i.test(html), "Report contains executable/external markup")
    window.fixtureReport = html
  })
  await go("/email", "Email breach check")
  await check("email label and announced provider errors", async () => {
    const input = document.querySelector('input[type="email"]')
    assert(input.labels.length > 0, "Email input has no persistent label")
    await fill(input, "fixture@example.com"); button("Check my exposure").click()
    await until(() => rootText().includes("Fixture provider unavailable"), "Provider error missing")
    assert(document.querySelector('[role="alert"]'), "Provider error is not announced")
  })
  emailFails = false
  await check("email success retains dossier entries", async () => {
    await fill(document.querySelector('input[type="email"]'), "fixture@example.com")
    button("Check my exposure").click()
    await until(() => rootText().includes("Added to your dossier"), "Email result missing")
    await go("/dossier", "Dossier")
    button("Download JSON").click(); await pause()
    const saved = JSON.parse(await downloads.at(-1).blob.text())
    assert(saved.counts.entries === 3, "Navigation lost prior findings")
  })
  await go("/photo", "Photo metadata check")
  await check("photo picker focus and result flow", async () => {
    const input = document.querySelector('input[type="file"]')
    input.focus(); assert(document.activeElement === input, "Photo input cannot receive focus")
    const files = new DataTransfer()
    files.items.add(new File(["fixture bytes, API response is mocked"], "fixture.png", { type: "image/png" }))
    input.files = files.files; input.dispatchEvent(new Event("change", { bubbles: true }))
    await until(() => rootText().includes("Added to your dossier"), "Photo result missing")
    noOverflow("photo result")
  })
  await go("/password", "Password breach check")
  await check("password input is labelled, masked and keyboard-focusable", async () => {
    const input = document.querySelector('input[type="password"]')
    assert(input.labels.length > 0 && input.type === "password", "Password input lacks a label or masking")
    input.focus(); assert(document.activeElement === input, "Password input cannot receive focus")
  })
  await go("/trap-lab", "Trap Lab")
  await check("demo trap interaction makes no API request", async () => {
    const before = requests.length
    await fill(document.querySelector('input[placeholder="Trap name"]'), "Fixture demo")
    document.querySelector('button[type="submit"]').click(); await pause()
    assert(requests.length === before, "Demo interaction made an API request")
    assert(rootText().includes("Demo mode"), "Demo label missing")
  })
  await check("admin login and expired-session fallback", async () => {
    button("Admin").click(); await pause()
    await fill(document.getElementById("admin-passphrase"), "fixture passphrase")
    button("Sign in").click()
    await until(() => rootText().includes("Fixture place"), "Authenticated alert fixture did not appear")
    assert(!rootText().includes("Demo mode"), "Authenticated mode still labelled as demo")
    noOverflow("authenticated alerts")
    expireAdmin = true
    buttons().find((item) => item.textContent.includes("Refresh")).click()
    await until(() => rootText().includes("Admin session expired"), "Expired session did not fall back to demo")
    assert(rootText().includes("Demo mode") && localStorage.getItem("eidolon:admin-token") === null, "Expired token was not cleared")
  })
  await go("/system", "Settings")
  await check("settings persist and contain working preferences", async () => {
    noOverflow("Settings preferences")
    assert(!rootText().includes("All systems quiet") && !rootText().includes("Hairlines only"), "Decorative system content remains")
    const input = document.querySelector('input[type="checkbox"]')
    input.click(); await pause()
    assert(input.checked && document.documentElement.classList.contains("reduce-motion"), "Reduce motion did not apply")
    button("Active").click(); await pause()
    await go("/dossier", "Dossier")
    assert(buttons().find((item) => item.textContent.trim().startsWith("Active"))?.getAttribute("aria-pressed") === "true", "Default dossier filter did not apply")
    await go("/system", "Settings")
    assert(document.querySelector('input[type="checkbox"]').checked && button("Active").getAttribute("aria-pressed") === "true", "Preferences did not survive navigation")
    button("All").click(); await pause()
  })
  assert(requests.every((request) => request.host === "audit.example.invalid"), "Non-fixture requests attempted")
  return { width: innerWidth, results, requests: requests.length, report: window.fixtureReport || null }
}

audit().then((result) => parent.postMessage({ kind: "eidolon-audit", complete: true, ...result }, "*"))
  .catch((error) => parent.postMessage({ kind: "eidolon-audit", complete: true, width: innerWidth, results: [...results, { name: "audit completion", pass: false, error: error.message }] }, "*"))
