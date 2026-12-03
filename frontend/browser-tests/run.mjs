// Drive the installed browser until the fixture explicitly finishes. CLI --dump-dom
// can snapshot a partially completed asynchronous audit and report a false failure.
import { chromium } from "playwright-core"
import { readFile, writeFile } from "node:fs/promises"
import { resolve, join, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const allowedRoot = resolve(root, ".browser-audit")
const output = resolve(process.argv[2] || "")
const executablePath = process.argv[3]
const widths = process.argv.slice(4).map(Number)
if (!output.startsWith(allowedRoot + sep)) throw new Error("Audit output must stay inside frontend/.browser-audit.")
if (!executablePath || widths.length === 0 || widths.some((width) => ![320, 390, 768, 1280].includes(width))) {
  throw new Error("Supply an installed browser and supported audit widths.")
}

const reports = []
async function withDeadline(operation, message) {
  let timer
  try {
    return await Promise.race([operation, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), 30000)
    })])
  } finally {
    clearTimeout(timer)
  }
}
async function openBrowser(profile) {
  const profilePath = join(output, profile)
  return chromium.launchPersistentContext(profilePath, {
    executablePath, headless: true, chromiumSandbox: true, timeout: 15000,
    // Keep the same browser protections as the original CLI audit. Only the
    // local debugging pipe is needed for completion/print automation.
    ignoreDefaultArgs: true,
    viewport: { width: 1400, height: 1100 }, serviceWorkers: "block",
    args: ["--headless=new", "--disable-gpu", "--remote-debugging-pipe", `--user-data-dir=${profilePath}`, "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-background-timer-throttling", "--disable-renderer-backgrounding"],
  })
}

async function runWidth(width) {
  const context = await openBrowser(`profile-${width}`)
  const page = context.pages()[0] || await context.newPage()
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))
  try {
    await page.goto(pathToFileURL(join(output, `audit-${width}.html`)).href, { waitUntil: "load", timeout: 30000 })
    // Wait in wall-clock time for the final message, rather than a virtual-time
    // budget. An incomplete audit still fails; no retries or assertion skips.
    await page.waitForFunction(() => {
      try {
        const report = JSON.parse(document.getElementById("eidolon-audit-results").textContent)
        return report.complete === true || report.results?.some((result) => result.name === "startup" && !result.pass)
      } catch { return false }
    }, null, { timeout: 30000, polling: 50 })
    const report = JSON.parse(await page.locator("#eidolon-audit-results").textContent())
    await writeFile(join(output, `${width}-results.json`), JSON.stringify(report, null, 2))
    for (const result of report.results || []) {
      console.log(`${result.pass ? "PASS" : "FAIL"} ${width} px ${result.name} ${result.error || ""}`)
    }
    if (report.complete !== true || report.width !== width || report.results?.length !== 14 || report.results.some((result) => result.pass !== true)) {
      throw new Error(`Audit failed or incomplete at ${width} px. Evidence: ${output}`)
    }
    if (errors.length) throw new Error(`Browser errors at ${width} px: ${errors.join("; ")}`)
    reports.push(report)
  } catch (error) {
    await writeFile(join(output, `${width}-dom.html`), await page.content())
    await writeFile(join(output, `${width}-errors.json`), JSON.stringify({ error: error.message, pageErrors: errors }, null, 2))
    throw error
  } finally {
    await context.close()
  }
}

async function main() {
  for (const width of widths) await runWidth(width)
  await writeFile(join(output, "results.json"), JSON.stringify(reports.map(({ width, results, requests }) => ({ width, results, requests })), null, 2))
  const fixture = reports.find((report) => report.report)
  if (!fixture) throw new Error("No printable fixture report was produced.")
  const htmlPath = join(output, "fixture-report.html")
  const pdfPath = join(output, "fixture-report.pdf")
  await writeFile(htmlPath, fixture.report)
  const context = await openBrowser("profile-print")
  try {
    const page = context.pages()[0] || await context.newPage()
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load", timeout: 30000 })
    await withDeadline(page.pdf({ path: pdfPath, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false }), "Browser print timed out.")
    const pdf = await readFile(pdfPath)
    if (pdf.length < 1000 || pdf.subarray(0, 5).toString() !== "%PDF-") throw new Error("Browser print did not create a PDF.")
  } finally {
    await context.close()
  }
  console.log("PASS offline report prints to PDF")
  console.log(`Audit evidence: ${output}`)
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
