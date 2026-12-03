// Build offline audit pages. run.mjs waits for their explicit completion message.
import { build } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import { resolve, join, sep } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const allowedRoot = resolve(root, ".browser-audit")
const output = resolve(process.argv[2] || join(allowedRoot, String(Date.now())))
if (!output.startsWith(allowedRoot + sep)) throw new Error("Audit output must stay inside frontend/.browser-audit.")
await mkdir(output, { recursive: true })
await build({
  configFile: false, root, plugins: [react(), tailwindcss()], logLevel: "warn",
  define: { "import.meta.env.VITE_API_BASE": JSON.stringify("https://audit.example.invalid"), "process.env.NODE_ENV": JSON.stringify("production") },
  build: { outDir: output, emptyOutDir: false, minify: false, cssCodeSplit: false,
    lib: { entry: resolve(root, "browser-tests/harness.jsx"), name: "EidolonAudit", formats: ["iife"], fileName: "audit" } },
})
const files = await readdir(output)
const js = await readFile(join(output, files.find((name) => name.endsWith(".js"))), "utf8")
const css = await readFile(join(output, files.find((name) => name.endsWith(".css"))), "utf8")
const frame = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'"><style>${css}</style></head><body><div id="root"></div><script>addEventListener('error', event => parent.postMessage({kind:'eidolon-audit', width:innerWidth, results:[{name:'startup',pass:false,error:event.message}]}, '*'));</script><script>${js.replaceAll("</script", "<\\/script")}</script></body></html>`

for (const width of [320, 390, 768, 1280]) {
  const page = join(output, `audit-${width}.html`)
  const outer = `<!doctype html><html><body style="margin:0"><iframe title="EIDOLON fixture audit" style="border:0;width:${width}px;height:900px" id="audit-frame"></iframe><pre id="eidolon-audit-results">Pending</pre><script>
const frame = document.getElementById('audit-frame');
addEventListener('message', event => { if(event.source === frame.contentWindow && event.data.kind === 'eidolon-audit') document.getElementById('eidolon-audit-results').textContent = JSON.stringify(event.data) });
frame.srcdoc = ${JSON.stringify(frame).replaceAll("<", "\\u003c")};
</script></body></html>`
  await writeFile(page, outer)
}
console.log(`Prepared offline audit pages: ${output}`)
