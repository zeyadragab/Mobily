// node docs/guide/build-guide.mjs
// Writes: docs/System-Guide.html (self-contained, print to PDF) and docs/uat-script/by-role/UAT-<role>.html + .md
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { roleNames, roleCards, screens, tasks, limits, problems, roleViews, devChecks } from './content.mjs'
import { meta, before, sections, signoff } from '../uat-script/steps.mjs'

const here = (p) => new URL(p, import.meta.url)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const code = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>')
const img = (slug) => {
  const f = here(`./screens/${slug}.jpg`)
  return existsSync(f) ? `<img alt="${esc(slug)}" src="data:image/jpeg;base64,${readFileSync(f).toString('base64')}">` : ''
}

// ---- who sees which screen (read from the app's own access rules) ----
const rolesTs = readFileSync(here('../../apps/admin/src/lib/roles.ts'), 'utf8')
const ALL = ['owner', 'manager', 'cashier', 'warehouse', 'accountant', 'web_admin'], BUY = ['owner', 'manager', 'accountant', 'warehouse']
const access = {}
for (const m of rolesTs.matchAll(/\{ to: '([^']+)', label: '([^']+)'.*?roles: (\[[^\]]*\]|ALL|BUYING)/g)) {
  const r = m[3]; let list = []
  if (r === 'ALL') list = ALL; else if (r === 'BUYING') list = BUY
  else { if (r.includes('...ALL')) list.push(...ALL); for (const x of r.matchAll(/'([a-z_]+)'/g)) list.push(x[1]) }
  access[m[1].slice(1) || 'dashboard'] = list
}
const chips = (slug) => (access[slug] ?? []).map((r) => `<span class="chip">${esc(r)}</span>`).join('')

const css = `
:root{--fg:#111;--mut:#555;--line:#d5d5d5;--bg:#fff;--soft:#f5f5f5;--acc:#5b3df5}
@media (prefers-color-scheme:dark){:root{--fg:#eee;--mut:#aaa;--line:#444;--bg:#141414;--soft:#1f1f1f;--acc:#9d8bff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 system-ui,"Segoe UI",Tahoma,sans-serif}
main{max-width:980px;margin:0 auto;padding:24px 16px 64px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:21px;margin:40px 0 8px;border-bottom:2px solid var(--line);padding-bottom:6px;break-after:avoid}h3{font-size:17px;margin:0}
.sub{color:var(--mut);margin:0 0 20px}.card{border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:14px 0;background:var(--soft);break-inside:avoid}
.card h3 .ar{color:var(--acc);margin-inline-start:8px}.card img{width:100%;border:1px solid var(--line);border-radius:8px;margin:10px 0}
.chip{display:inline-block;font-size:11px;border:1px solid var(--line);border-radius:99px;padding:0 8px;margin:2px 4px 2px 0;color:var(--mut)}
ol,ul{padding-inline-start:22px}li{margin:3px 0}.tip{border-inline-start:4px solid var(--acc);padding:4px 10px;margin:8px 0;color:var(--mut)}
table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border:1px solid var(--line);padding:6px 8px;text-align:start;vertical-align:top}th{background:var(--soft)}
code{background:var(--soft);padding:0 4px;border-radius:4px;font-size:13px}.wrap{overflow-x:auto}
.flow{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}.flow span{border:1px solid var(--line);background:var(--soft);border-radius:10px;padding:6px 10px}.flow i{font-style:normal;color:var(--mut)}
.toc a{display:inline-block;margin:2px 10px 2px 0;color:var(--acc);text-decoration:none}
.res{white-space:nowrap}.res span{display:block}.id{white-space:nowrap;font-weight:700}.notes{min-width:140px}.who{color:var(--mut)}
@media print{main{max-width:none;padding:0}body{font-size:11px}.noprint{display:none}tr{break-inside:avoid}}`
const shell = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${css}</style></head><body><main>${body}</main></body></html>\n`

// ================= SYSTEM GUIDE =================
const flow = (items) => `<div class="flow">${items.map((x, i) => `${i ? '<i>→</i>' : ''}<span>${esc(x)}</span>`).join('')}</div>`
let g = `<h1>Phone Store Admin — System Guide</h1><p class="sub">https://mobily-eta.vercel.app · screenshots taken on the live system, 20 Nov 2026 · for owner, manager, cashier, warehouse, accountant and technician</p>
<p class="noprint sub">Print to PDF with Ctrl+P. Screens are in Arabic; this guide names each button exactly as it appears.</p>
<div class="toc noprint"><a href="#start">1 Start</a><a href="#roles">2 Roles</a><a href="#flows">3 Daily flows</a><a href="#tasks">4 Common tasks</a><a href="#screens">5 Every screen</a><a href="#rules">6 Limits and approvals</a><a href="#help">7 If something is blocked</a></div>
<h2 id="start">1. Start</h2><ol><li>Open the system address and sign in with your own email and password. Never share a login.</li><li>The left menu shows only the screens your role may open.</li><li>The top bar shows the shift state ("الوردية مفتوحة" / "مغلقة"), alerts, tasks and approvals.</li><li>Before selling: the owner or manager must have filled the store details (Settings) and someone must open the shift (Cash screen).</li></ol>
<h2 id="roles">2. Roles</h2><table><tr><th>Role</th><th>What this person does</th></tr>${roleCards.map(([r, t]) => `<tr><td><b>${esc(roleNames[r])}</b></td><td>${esc(t)}</td></tr>`).join('')}</table>
${Object.entries(roleViews).map(([r, v]) => '<h3>What the ' + esc(r) + ' sees</h3>' + v.map(([slug, cap]) => '<div class="card"><p>' + esc(cap) + '</p>' + img(slug) + '</div>').join('')).join('')}
<h2 id="flows">3. Daily flows</h2>
<h3>Every day</h3>${flow(['Open shift (count drawers)', 'Sell / return / repair', 'Collect debts and installments', 'Close shift (count drawers)', 'Owner reviews differences'])}
<h3>Buying stock</h3>${flow(['Manager: purchase order', 'Owner approves', 'Send to supplier', 'Warehouse receives (full or partial)', 'Supplier balance updates', 'Pay the supplier'])}
<h3>Or receive directly</h3>${flow(['Supply wizard: supplier + invoice', 'Items', 'Prices and payment', 'Stock up, supplier debt recorded'])}
<h3>Selling a phone</h3>${flow(['Register IMEI with cost', 'Sell by scanning the IMEI', 'Warranty starts', 'Return → inspection → decide'])}
<h3>Repair</h3>${flow(['Cashier receives device', 'Technician inspects and prices', 'Customer approves', 'Repair', 'Payment and delivery'])}
<h2 id="tasks">4. Common tasks</h2>${tasks.map(([t, slug, steps]) => `<div class="card"><h3>${esc(t)}</h3><ol>${steps.map((s) => `<li>${code(s)}</li>`).join('')}</ol>${img(slug)}</div>`).join('')}
<h2 id="screens">5. Every screen</h2>${screens.map(([slug, ar, what, how, tip]) => `<div class="card"><h3>${esc(slug.replace(/-/g, ' '))}<span class="ar">${esc(ar)}</span></h3><p>${esc(what)}</p>${chips(slug)}<h4>How</h4><ol>${how.map((s) => `<li>${code(s)}</li>`).join('')}</ol>${tip ? `<p class="tip">${esc(tip)}</p>` : ''}${img(slug)}</div>`).join('')}
<h2 id="rules">6. Limits and approvals</h2><p>These are the current settings (Settings → الحدود والموافقات). The owner may change them. The owner's own actions do not need approval.</p><div class="wrap"><table><tr><th>Action</th><th>Limit</th><th>Then</th></tr>${limits.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>
<h2 id="help">7. If something is blocked</h2><table><tr><th>You see</th><th>Do this</th></tr>${problems.map(([a, b]) => `<tr><td dir="auto">${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</table>`
writeFileSync(here('../System-Guide.html'), shell('Phone Store Admin — System Guide', g))

// ================= UAT PER ROLE =================
const isOwnerStep = (id, act) => /^\(Owner\)/.test(act) || id === 'C4'
const pick = {
  owner: (s, [id, act]) => 'AI'.includes(s.id) || (s.id === 'G' && isOwnerStep(id, act)) || id === 'C4' || s.id === 'H',
  manager: (s, [id, act]) => (s.id === 'C' && id !== 'C4') || s.id === 'H',
  cashier: (s, [id]) => s.id === 'B' || id === 'G1' || id === 'G5' || s.id === 'H',
  warehouse: (s) => s.id === 'D' || s.id === 'H',
  accountant: (s, [id]) => s.id === 'E' || id === 'G6' || s.id === 'H',
  technician: (s) => s.id === 'F' || s.id === 'H',
}
mkdirSync(here('../uat-script/by-role/'), { recursive: true })
const menu = (role) => Object.entries(access).filter(([, l]) => l.includes(role)).map(([slug]) => slug)
const slugToAr = Object.fromEntries(screens.map(([s, ar]) => [s, ar]))
for (const role of Object.keys(pick)) {
  const steps = sections.flatMap((s) => s.steps.filter((st) => pick[role](s, st)).map((st) => ({ ...st, sec: s.title })))
  const bySec = [...new Set(steps.map((x) => x.sec))]
  const screensIn = menu(role).filter((s) => slugToAr[s]).map((s) => `${slugToAr[s]} (${s})`)
  const shots = (roleViews[role] ?? [['dashboard','']]).map(([slug, cap]) => '<p>' + esc(cap) + '</p>' + img(slug)).join('')
  const rows = (sec) => steps.filter((x) => x.sec === sec).map((st) => `<tr><td class="id">${st[3] ? '★ ' : ''}${st[0]}</td><td dir="auto">${code(st[1])}</td><td dir="auto">${code(st[2])}</td><td class="res"><span>☐ Pass</span><span>☐ Fail</span></td><td class="notes">${devChecks[st[0]] ? '<small>' + esc(devChecks[st[0]]) + '</small>' : ''}</td></tr>`).join('')
  const blocking = steps.filter((x) => x[3]).length
  const html = `<h1>UAT — ${esc(roleNames[role])}</h1><p class="sub">${esc(meta.site)} · ${esc(meta.version)} · ${steps.length} steps, ${blocking} blocking (★)</p>
<h2>Before you start</h2><ol>${before.map((b) => `<li>${code(b)}</li>`).join('')}</ol>
<h2>Screens this role must be able to open</h2><p>${screensIn.length ? screensIn.map(esc).join(' · ') : 'Dashboard, Maintenance board and Attendance only.'}</p>
<h2>Screens in the live system</h2>${shots ? `<div class="card">${shots}</div>` : ''}
${bySec.map((sec) => `<h2>${esc(sec)}</h2><div class="wrap"><table><thead><tr><th>ID</th><th>Do this</th><th>Expected</th><th>Result</th><th>Notes</th></tr></thead><tbody>${rows(sec)}</tbody></table></div>`).join('')}
<h2>Sign-off</h2>${signoff.map((x) => `<p style="border-bottom:1px solid var(--line);padding:10px 0">${esc(x)}:</p>`).join('')}`
  writeFileSync(here(`../uat-script/by-role/UAT-${role}.html`), shell(`UAT — ${roleNames[role]}`, html))
  let md = `# UAT — ${roleNames[role]}\n\n${meta.site} · ${meta.version}\n\n${steps.length} steps, ${blocking} blocking (★)\n\n`
  for (const sec of bySec) { md += `## ${sec}\n\n| ID | Do this | Expected | Result | Notes |\n|---|---|---|---|---|\n`; for (const st of steps.filter((x) => x.sec === sec)) md += `| ${st[3] ? '★ ' : ''}${st[0]} | ${st[1].replace(/\|/g, '\\|')} | ${st[2].replace(/\|/g, '\\|')} | ☐ Pass ☐ Fail | |\n`; md += '\n' }
  writeFileSync(here(`../uat-script/by-role/UAT-${role}.md`), md)
  console.log(role.padEnd(11), steps.length, 'steps')
}
console.log('guide ok; screens documented:', screens.length, 'of', Object.keys(access).length, 'in access rules')
