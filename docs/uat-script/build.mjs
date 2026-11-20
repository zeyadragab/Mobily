// node docs/uat-script/build.mjs  ->  docs/UAT-test-script.md and docs/UAT-test-script.html (print to PDF from the browser)
import { writeFileSync } from 'node:fs'
import { meta, before, sections, signoff } from './steps.mjs'

const out = (name) => new URL(`../${name}`, import.meta.url)
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const code = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>')
const total = sections.reduce((n, s) => n + s.steps.length, 0)
const blocking = sections.reduce((n, s) => n + s.steps.filter((x) => x[3]).length, 0)

const NOT_RUN = 'Steps B5, B7, B10, B17, C1–C3, C10, D2–D5, E5, F2–F3, G1, G6–G7 follow the design and the code. The developer has not run them yet. If reality differs, mark FAIL and write what you saw; we then decide whether the script or the system is wrong.'

// ---------- markdown ----------
let md = `# ${meta.title}\n\n${meta.site} · version ${meta.version}\n\n${total} steps, ${blocking} blocking (★).\n\n## Before you start\n\n${before.map((b, i) => `${i + 1}. ${b}`).join('\n')}\n\n> ${NOT_RUN}\n\n`
for (const s of sections) {
  md += `## ${s.title}\n\n*Who: ${s.who}*\n\n| ID | Do this | Expected | Result | Notes |\n|---|---|---|---|---|\n`
  for (const [id, act, exp, blk] of s.steps) md += `| ${blk ? '★ ' : ''}${id} | ${act.replace(/\|/g, '\\|')} | ${exp.replace(/\|/g, '\\|')} | ☐ Pass ☐ Fail | |\n`
  md += '\n'
}
md += `## Sign-off\n\n${signoff.map((x) => `- ${x}: ______________________`).join('\n')}\n`
writeFileSync(out('UAT-test-script.md'), md)

// ---------- html (printable) ----------
const rows = (s) => s.steps.map(([id, act, exp, blk]) => `<tr><td class="id">${blk ? '★ ' : ''}${id}</td><td dir="auto">${code(act)}</td><td dir="auto">${code(exp)}</td><td class="res"><span>☐ Pass</span><span>☐ Fail</span></td><td class="notes"></td></tr>`).join('')
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(meta.title)}</title>
<style>
  :root{--fg:#111;--mut:#555;--line:#cfcfcf;--bg:#fff;--soft:#f4f4f4}
  @media (prefers-color-scheme:dark){:root{--fg:#eee;--mut:#aaa;--line:#444;--bg:#151515;--soft:#202020}}
  *{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.5 system-ui,"Segoe UI",Tahoma,sans-serif}
  main{max-width:1100px;margin:0 auto;padding:24px 16px}
  h1{font-size:24px;margin:0 0 4px} h2{font-size:18px;margin:32px 0 4px;break-after:avoid}
  .sub{color:var(--mut);margin:0 0 16px}
  ol{padding-inline-start:20px} li{margin:4px 0}
  .note{background:var(--soft);border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin:16px 0;color:var(--mut)}
  .who{color:var(--mut);margin:0 0 8px}
  .wrap{overflow-x:auto}
  table{width:100%;border-collapse:collapse;min-width:720px} th,td{border:1px solid var(--line);padding:6px 8px;vertical-align:top;text-align:start}
  th{background:var(--soft)} .id{white-space:nowrap;font-weight:700} .res{white-space:nowrap} .res span{display:block}
  .notes{min-width:140px} code{background:var(--soft);padding:0 4px;border-radius:4px;font-size:12px}
  .sign p{margin:14px 0;border-bottom:1px solid var(--line);padding-bottom:4px}
  @media print{ main{max-width:none;padding:0} tr{break-inside:avoid} h2{break-before:auto} .noprint{display:none} body{font-size:11px} }
</style></head><body><main>
<h1>${esc(meta.title)}</h1>
<p class="sub">${esc(meta.site)} · version ${esc(meta.version)} · ${total} steps, ${blocking} blocking (★)</p>
<p class="noprint sub">Print this page to PDF from the browser (Ctrl+P). Tick the boxes by hand.</p>
<h2>Before you start</h2><ol>${before.map((b) => `<li>${code(b)}</li>`).join('')}</ol>
<p class="note">${esc(NOT_RUN)}</p>
${sections.map((s) => `<h2>${esc(s.title)}</h2><p class="who">Who: ${esc(s.who)}</p><div class="wrap"><table><thead><tr><th>ID</th><th>Do this</th><th>Expected</th><th>Result</th><th>Notes</th></tr></thead><tbody>${rows(s)}</tbody></table></div>`).join('\n')}
<h2>Sign-off</h2><div class="sign">${signoff.map((x) => `<p>${esc(x)}:</p>`).join('')}</div>
</main></body></html>
`
writeFileSync(out('UAT-test-script.html'), html)
console.log(`${total} steps (${blocking} blocking) -> docs/UAT-test-script.md and .html`)
