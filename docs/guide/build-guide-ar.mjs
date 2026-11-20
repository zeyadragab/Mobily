// node docs/guide/build-guide-ar.mjs  ->  docs/System-Guide-AR.html (عربي، من اليمين لليسار، يُطبع PDF من المتصفح)
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { roleLabel, intro, roles, firstDay, daily, screens, processes, concepts, limits, problems, golden, faq } from './content-ar.mjs'

const here = (p) => new URL(p, import.meta.url)
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const img = (slug) => existsSync(here(`./screens/${slug}.jpg`)) ? `<img alt="${esc(slug)}" src="data:image/jpeg;base64,${readFileSync(here(`./screens/${slug}.jpg`)).toString('base64')}">` : ''

// من يرى أي شاشة: مأخوذ من قواعد الوصول في التطبيق نفسه (الأدوار الأربعة المستخدمة فقط)
const rolesTs = readFileSync(here('../../apps/admin/src/lib/roles.ts'), 'utf8')
const ALL = ['owner', 'manager', 'cashier', 'warehouse', 'accountant', 'web_admin'], BUY = ['owner', 'manager', 'accountant', 'warehouse']
const access = {}
for (const m of rolesTs.matchAll(/\{ to: '([^']+)', label: '([^']+)'.*?roles: (\[[^\]]*\]|ALL|BUYING)/g)) {
  const r = m[3]; let l = []
  if (r === 'ALL') l = ALL; else if (r === 'BUYING') l = BUY
  else { if (r.includes('...ALL')) l.push(...ALL); for (const x of r.matchAll(/'([a-z_]+)'/g)) l.push(x[1]) }
  access[m[1].slice(1) || 'dashboard'] = l
}
const used = ['owner', 'manager', 'cashier', 'technician']
const chips = (slug) => used.filter((r) => (access[slug] ?? []).includes(r)).map((r) => `<span class="chip">${roleLabel[r]}</span>`).join('')

const css = `
:root{--fg:#111;--mut:#555;--line:#d5d5d5;--bg:#fff;--soft:#f6f6f6;--acc:#5b3df5}
@media (prefers-color-scheme:dark){:root{--fg:#eee;--mut:#aaa;--line:#444;--bg:#141414;--soft:#1f1f1f;--acc:#a898ff}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.9 "Segoe UI",Tahoma,Arial,sans-serif}
main{max-width:960px;margin:0 auto;padding:24px 16px 80px}
h1{font-size:30px;margin:0 0 4px}h2{font-size:23px;margin:44px 0 10px;border-bottom:3px solid var(--acc);padding-bottom:6px;break-after:avoid}h3{font-size:18px;margin:0 0 4px}h4{margin:10px 0 2px;color:var(--acc)}
.sub{color:var(--mut);margin:0 0 18px}.card{border:1px solid var(--line);border-radius:14px;padding:14px 18px;margin:16px 0;background:var(--soft);break-inside:avoid}
.card img{width:100%;border:1px solid var(--line);border-radius:10px;margin:10px 0}
.chip{display:inline-block;font-size:12px;border:1px solid var(--line);border-radius:99px;padding:0 10px;margin:2px 0 2px 6px;color:var(--mut)}
ol,ul{padding-inline-start:26px}li{margin:4px 0}.tip{border-inline-start:5px solid var(--acc);padding:4px 12px;margin:10px 0;background:var(--bg)}
table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border:1px solid var(--line);padding:8px 10px;text-align:start;vertical-align:top}th{background:var(--soft)}
.toc a{display:inline-block;margin:3px 0 3px 14px;color:var(--acc);text-decoration:none}.wrap{overflow-x:auto}
.golden li{font-weight:600}.num{display:inline-block;background:var(--acc);color:#fff;border-radius:99px;min-width:26px;height:26px;text-align:center;line-height:26px;margin-inline-end:8px;font-size:14px}
@media print{main{max-width:none;padding:0}body{font-size:12px}.noprint{display:none}h2{break-before:auto}}`

const ol = (a) => `<ol>${a.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>`
const cashierShots = [
  ['role-cashier-dashboard', 'الشاشة الرئيسية للكاشير: 3 كروت بس.'],
  ['role-cashier-menu', 'آخر قائمة الكاشير: المنتجات والمخزون وطلبات الموقع والأجهزة والتنبيهات وضريبة الموبايل والحضور.'],
  ['role-cashier-denied', 'لو الكاشير فتح صفحة مش من صلاحيته (زي التقارير) بتظهر «غير مصرح».'],
  ['role-cashier-cash', 'شاشة الورديات قبل فتح الوردية: «لا توجد وردية نشطة».'],
]
const ttl = (t, id) => `<h2 id="${id}">${t}</h2>`
let b = `<h1>${intro.title}</h1><p class="sub">${intro.subtitle}<br>عنوان النظام: https://mobily-eta.vercel.app · لقطات الشاشة من النظام الفعلي (20 نوفمبر 2026)</p>
<p class="noprint sub">للطباعة أو الحفظ PDF: اضغط Ctrl+P من المتصفح.</p>
<div class="toc noprint"><a href="#s1">١ مقدمة</a><a href="#s2">٢ الأدوار</a><a href="#s3">٣ الإعداد أول مرة</a><a href="#s4">٤ يومك في الشغل</a><a href="#s5">٥ العمليات خطوة بخطوة</a><a href="#s6">٦ كل الشاشات</a><a href="#s7">٧ المفاهيم</a><a href="#s8">٨ الحدود والموافقات</a><a href="#s9">٩ لو حصلت مشكلة</a><a href="#s10">١٠ القواعد الذهبية</a><a href="#s11">١١ أسئلة شائعة</a></div>
${ttl('١. مقدمة وتسجيل الدخول', 's1')}<h3>النظام بيعمل إيه؟</h3><ul>${intro.what.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
<h3>الدخول للنظام</h3>${ol(intro.login)}
<h3>الشريط العلوي</h3><table><tr><th>العنصر</th><th>معناه</th></tr>${intro.topbar.map(([a, c]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(c)}</td></tr>`).join('')}</table>
<div class="card">${img('dashboard')}<p class="sub">الشاشة الرئيسية للمدير: ملخص اليوم والقائمة على اليمين.</p></div>
${ttl('٢. الأدوار: كل واحد بيشوف إيه', 's2')}
<table><tr><th>الدور</th><th>شغله</th><th>ملاحظات</th></tr>${roles.map(([, n, w, c]) => `<tr><td><b>${n}</b></td><td>${esc(w)}</td><td>${esc(c)}</td></tr>`).join('')}</table>
<p class="tip">بما إن عدد العاملين قليل، المدير بيغطي شغل المخزن والمحاسب، والمالك بيراجع سجل العمليات والتقارير. لو الكاشير محتاج يستلم بضاعة، المالك يضيف له صلاحية إضافية.</p>
${cashierShots.map(([s, c]) => `<div class="card">${img(s)}<p class="sub">${esc(c)}</p></div>`).join('')}
${ttl('٣. الإعداد أول مرة (بالترتيب)', 's3')}<p>اتبع الترتيب ده لأن كل خطوة بتعتمد على اللي قبلها:</p>
${firstDay.map(([t, d], i) => `<div class="card"><h3><span class="num">${i + 1}</span>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('')}
${ttl('٤. يومك في الشغل', 's4')}${daily.map(([, t, steps]) => `<div class="card"><h3>${t}</h3>${ol(steps)}</div>`).join('')}
${ttl('٥. العمليات الأساسية خطوة بخطوة', 's5')}${processes.map(([t, s, steps]) => `<div class="card"><h3>${esc(t)}</h3>${ol(steps)}${img(s)}</div>`).join('')}
${ttl('٦. شرح كل شاشة', 's6')}<p>تحت كل شاشة: الغرض منها، مين بيفتحها، الخطوات، وملاحظات مهمة.</p>
${screens.map(([slug, ar, what, how, tip]) => `<div class="card"><h3>${esc(ar)}</h3><p>${esc(what)}</p>${chips(slug) ? `<p>بيفتحها: ${chips(slug)}</p>` : ''}<h4>الخطوات</h4>${ol(how)}${tip ? `<p class="tip">${esc(tip)}</p>` : ''}${img(slug)}</div>`).join('')}
${ttl('٧. المفاهيم الأساسية', 's7')}<table><tr><th>المفهوم</th><th>معناه</th></tr>${concepts.map(([a, c]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(c)}</td></tr>`).join('')}</table>
${ttl('٨. حدود الموافقات', 's8')}<p>دي الحدود الحالية (الإعدادات ← الحدود والموافقات). المالك يقدر يغيرها، وعمليات المالك نفسه مبتحتاجش موافقة.</p><div class="wrap"><table><tr><th>الإجراء</th><th>الحد</th><th>اللي بيحصل</th></tr>${limits.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>
${ttl('٩. لو حصلت مشكلة', 's9')}<table><tr><th>اللي بيظهر لك</th><th>اعمل إيه</th></tr>${problems.map(([a, c]) => `<tr><td>${esc(a)}</td><td>${esc(c)}</td></tr>`).join('')}</table>
${ttl('١٠. القواعد الذهبية', 's10')}<ol class="golden">${golden.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
${ttl('١١. أسئلة شائعة', 's11')}${faq.map(([q, a]) => `<div class="card"><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join('')}`

writeFileSync(here('../System-Guide-AR.html'), `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${intro.title}</title><style>${css}</style></head><body><main>${b}</main></body></html>\n`)
console.log('ok. screens:', screens.length, 'processes:', processes.length, 'images:', (b.match(/<img /g) || []).length)
