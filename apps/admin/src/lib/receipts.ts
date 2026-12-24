import { formatEGP, toMinor } from './money'
import { escapeHtml, printDocument } from './print'
import { whatsappDigits } from './repairs'
import { formatCairo } from './time'
import LOGO from '../assets/receipt-logo.png?inline'
import QR from '../assets/receipt-qr.png?inline'

/** Printed documents and WhatsApp links for the sale invoice, return, installment receipt, repair receipt and trade-in contract.
 *  The store header and the footer text come from the store settings (lib/print.ts); the paper size too. */

const money = (v: number | string) => formatEGP(toMinor(v))
const row = (label: string, value: string) => `<tr><th style="width:40%">${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`

/** wa.me link. The message is opened by the person, nothing is sent by the app. Null when there is no usable phone. */
export function waLink(phone: string | null | undefined, text: string): string | null {
  const d = whatsappDigits(phone ?? '')
  return d.length >= 8 ? `https://wa.me/${d}?text=${encodeURIComponent(text)}` : null
}

export type SaleDoc = {
  invoice_number: string; created_at: string; customer_name: string | null; customer_phone: string | null
  subtotal: string; discount: string; total: string; notes: string | null
  lines: { name: string; qty: number; unit_price: string; serials: string[] | null }[]
  payments: { label: string; amount: string }[]
  /** the customer's debt right now (after this invoice); shown only when the store setting allows it */
  balance?: number | null
}

// LOGO and QR are embedded as data URLs: an image fetched while the print dialog opens can come out blank.
/** Contact numbers printed on the sale receipt. */
const STORE_PHONES = ['0227475070', '01111098072']
const SUPPORT_PHONE = '01111098047'

const SALE_CSS = `
  body{font-family:Tahoma,Arial,sans-serif;color:#000;font-size:11px;padding:0 2mm}
  .top{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-bottom:6px}
  .top img{width:32mm;height:auto;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .top .ph{direction:ltr;text-align:left;font-weight:bold;font-size:13px;line-height:1.5}
  .ttl{margin:4px 0 8px;text-align:center;font-weight:bold;font-size:14px;border:1px solid #000;padding:3px 0}
  .meta{display:flex;justify-content:space-between;gap:6px;font-weight:bold;font-size:11px;margin:3px 0}
  table.g{width:100%;border-collapse:collapse;margin:6px 0;table-layout:fixed}
  table.g th,table.g td{border:1px solid #000;padding:3px 3px;font-size:10.5px;text-align:center;font-weight:bold;word-break:break-word}
  table.g td.nm{font-size:11.5px;padding:4px 3px 8px;border-bottom:1px dashed #000}
  table.g td.sn{font-size:8.5px;font-weight:normal;direction:ltr}
  table.g td.lb{text-align:center;font-size:11px} table.g td.vl{font-size:11.5px}
  .pol{font-size:10px;line-height:1.9;font-weight:bold;margin:8px 0 4px}
  .sup{text-align:center;border:1px solid #000;padding:3px;margin:6px 0;font-weight:bold;font-size:11px}
  .sup .ph2{direction:ltr;display:inline-block;margin-inline-start:6px;font-size:13px}
  .bot{display:flex;align-items:center;gap:8px;margin-top:6px}
  .bot img{width:25mm;height:25mm;image-rendering:pixelated}
  .bot .thx{flex:1;text-align:center;font-size:11px;font-weight:bold;line-height:1.7}
  .bot .thx .brand{font-size:14px}`

export function printSaleInvoice(d: SaleDoc, showBalance: boolean) {
  const items = d.lines.map((l) => `<tr><td colspan="4" class="nm">${escapeHtml(l.name)}</td></tr>
    <tr><td>${escapeHtml(formatEGP(toMinor(l.unit_price) * l.qty))}</td><td>${escapeHtml(money(l.unit_price))}</td><td>${l.qty}</td><td class="sn">${l.serials?.length ? escapeHtml(l.serials.join(' · ')) : ''}</td></tr>`).join('')
  const total = (label: string, value: string) => `<tr><td colspan="2" class="vl">${escapeHtml(value)}</td><td colspan="2" class="lb">${escapeHtml(label)}</td></tr>`
  const paid = d.payments.map((p) => total(`المسدد ${p.label}`, money(p.amount))).join('')
  printDocument(`فاتورة ${d.invoice_number}`, `
    <div class="top">
      <img src="${LOGO}" alt="Phone Store">
      <div class="ph">${STORE_PHONES.map((p) => `<div>${p}</div>`).join('')}</div>
    </div>
    <div class="ttl">فاتورة مبيعات</div>
    <div class="meta"><span>إذن رقم: <bdi>${escapeHtml(d.invoice_number)}</bdi></span><span>التاريخ: ${escapeHtml(formatCairo(d.created_at).split(/[،,]/)[0])}</span></div>
    <div class="meta"><span>اسم العميل: ${escapeHtml(d.customer_name || 'نقدي')}${d.customer_phone ? ` - <bdi>${escapeHtml(d.customer_phone)}</bdi>` : ''}</span></div>
    <div class="meta"><span>الوقت والتاريخ: ${escapeHtml(formatCairo(d.created_at))}</span></div>
    <table class="g">
      <tr><th colspan="4">اسم الصنف</th></tr>
      <tr><th>الإجمالي</th><th>السعر</th><th>العدد</th><th>C/N</th></tr>
      ${items}
      ${total('إجمالي القيمة', money(d.subtotal))}
      ${total('قيمة الخصم', money(d.discount))}
      ${total('قيمة الفاتورة', money(d.total))}
      ${paid}
      ${showBalance && d.balance != null && d.balance > 0 ? total('الرصيد الحالي على العميل', formatEGP(d.balance)) : ''}
    </table>
    ${d.notes ? `<p class="muted">${escapeHtml(d.notes)}</p>` : ''}
    <div class="pol">سياسة الاستبدال والاسترجاع:-<br>تقديم أصل فاتورة البيع<br>أن تكون البضاعة بحالتها الأصلية وقت الشراء ومحكمة الغلق بستيكر توكيل المنتج وذلك فقط لاسترجاعها بدون عيب<br>الاسترجاع والاستبدال خلال 14 يوم<br>في حالة وجود عيب صناعة يتم إحضار تقرير من الوكيل بالعيب<br>يحق للعميل الاسترجاع والاستبدال من أي فرع</div>
    <div class="sup">الدعم الفني <span class="ph2">${SUPPORT_PHONE}</span></div>
    <div class="bot">
      <div class="thx">نسعد بخدمتكم دائمًا<div class="brand">PHONE STORE</div></div>
      <img src="${QR}" alt="QR">
    </div>`, { footer: 'sale', branded: SALE_CSS })
}

export function saleWhatsApp(d: SaleDoc, storeName: string): string | null {
  const body = d.lines.map((l) => `• ${l.name} × ${l.qty}`).join('\n')
  return waLink(d.customer_phone, `${storeName ? `${storeName}\n` : ''}فاتورة رقم ${d.invoice_number}\n${body}\nالإجمالي: ${money(d.total)}\nشكرًا لتعاملكم معنا.`)
}

export type ReturnDoc = {
  return_number: string; created_at: string; invoice_number: string; customer_name: string | null; reason: string
  refund_total: string; debt_reduction: string; manual_reduction: string; refund_label: string
}
export function printReturnReceipt(d: ReturnDoc) {
  printDocument(`مرتجع ${d.return_number}`, `
    <h1>إيصال مرتجع <bdi>${escapeHtml(d.return_number)}</bdi></h1>
    <p class="muted">${escapeHtml(formatCairo(d.created_at))}</p>
    <table>
      ${row('الفاتورة الأصلية', d.invoice_number)}
      ${d.customer_name ? row('العميل', d.customer_name) : ''}
      ${row('السبب', d.reason)}
      ${toMinor(d.refund_total) > 0 ? row(`المدفوع للعميل (${d.refund_label})`, money(d.refund_total)) : ''}
      ${toMinor(d.debt_reduction) > 0 ? row('خصم من مديونية العميل', money(d.debt_reduction)) : ''}
      ${toMinor(d.manual_reduction) > 0 ? row('خصم مصاريف المرتجع', money(d.manual_reduction)) : ''}
    </table>
    <div class="sign"><span>توقيع العميل: ____________</span><span>توقيع الموظف: ____________</span></div>`, { footer: 'return' })
}

export type InstallmentDoc = { receipt_no: string; plan_no: string | null; customer: string | null; amount: string | number; method: string; created_at: string }
export function printInstallmentReceipt(d: InstallmentDoc) {
  printDocument(`إيصال ${d.receipt_no}`, `
    <h1>إيصال تحصيل قسط <bdi>${escapeHtml(d.receipt_no)}</bdi></h1>
    <p class="muted">${escapeHtml(formatCairo(d.created_at))}</p>
    <table>
      ${d.plan_no ? row('الخطة', d.plan_no) : ''}
      ${d.customer ? row('العميل', d.customer) : ''}
      ${row('المبلغ المحصّل', money(d.amount))}
      ${row('طريقة الدفع', d.method)}
    </table>
    <div class="sign"><span>توقيع العميل: ____________</span><span>توقيع الموظف: ____________</span></div>`, { footer: 'installment' })
}

export type RepairDoc = {
  number: string; received_at: string; due_at: string | null; customer_name: string; customer_phone: string | null
  device_model: string; serial: string | null; imei1: string | null; complaint: string; intake_condition: string; accessories: string | null
  quote_total: number | string | null; warranty_days: number | null
}
const STORE_ADDRESS = '27 Darna Building, EL Saada street, Zahraa El Maadi'

const REPAIR_CSS = `
  @page{size:A4;margin:0}
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  body{margin:0;padding:0;font-family:Tahoma,Arial,sans-serif;color:#0b1f4d;font-size:11px;line-height:1.35}
  .pg{display:flex;flex-direction:column;gap:12px;height:296.5mm;padding:5mm 7mm 0;overflow:hidden}
  .hd{display:flex;align-items:center;gap:12px}
  .hd .logo{width:34mm;flex:none;border-radius:10px}
  .hd .t{flex:1;margin-inline-start:0;background:linear-gradient(90deg,#0a2a66,#14418f);color:#fff;font-weight:bold;font-size:18px;text-align:center;padding:7px 12px;border-radius:30px 0 0 30px;position:relative;overflow:hidden}
  .hd .t:after{content:"";position:absolute;inset-block:0;inset-inline-start:-14px;width:46px;background:linear-gradient(90deg,#2f8cff,#7cc2ff);transform:skewX(-24deg);opacity:.9}
  .no{display:flex;align-items:center;gap:6px;width:62mm;margin-top:-2px}
  .no b{background:#0a2a66;color:#fff;padding:5px 14px;border-radius:0 18px 18px 0;font-size:13px}
  .no span{flex:1;border:1.5px solid #0a2a66;border-radius:10px;padding:3px 8px;font-weight:bold;font-size:13px;direction:ltr;text-align:center;min-height:24px}
  .ln{display:grid;grid-template-columns:1fr 1fr;gap:6px 30px;font-weight:bold;font-size:12.5px}
  .ln div{display:flex;gap:4px;align-items:baseline}
  .f{flex:1;border-bottom:1.3px dotted #0a2a66;min-height:15px;padding:0 4px;font-weight:normal;color:#000}
  .row{display:flex;gap:16px}.row>*{flex:1}
  .card{border:2px solid #1f6fd6;border-radius:12px;position:relative;padding:20px 12px 8px;background:#fff}
  .card>h3{position:absolute;top:-1px;inset-inline-start:50%;transform:translate(50%,-50%);margin:0;white-space:nowrap;background:linear-gradient(90deg,#0a2a66,#1b53b0);color:#fff;font-size:13px;padding:3px 20px;border-radius:20px}
  [dir=rtl] .card>h3{transform:translate(50%,-50%);inset-inline-start:auto;right:50%}
  .card .ln1{display:flex;gap:4px;align-items:baseline;font-weight:bold;font-size:12.5px;margin:4px 0}
  .card.y{background:#fff6d6;border-color:#f2b705}.card.y>h3{background:#f2b705;color:#0a2a66}
  .card.wide{padding-top:22px}.card.grow{flex:1;display:flex;flex-direction:column}.card.grow .desc{flex:1}
  .ck{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;font-weight:bold;font-size:12.5px}
  .ck.one{grid-template-columns:1fr}
  .ck label{display:flex;align-items:center;gap:6px}
  .bx{width:14px;height:14px;border:1.8px solid #0a2a66;border-radius:3px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;line-height:1;flex:none}
  .pat{display:grid;grid-template-columns:repeat(3,22px);gap:4px 14px;justify-content:center;border:1.5px solid #f2b705;border-radius:8px;padding:6px;background:#fff;margin-top:3px}
  .pat i{width:14px;height:14px;border:1.6px solid #0a2a66;border-radius:50%;display:block}
  .note{font-size:9px;font-weight:bold;line-height:1.45;margin-top:2px}
  .desc{min-height:40px;font-size:12px;padding:2px 6px;background:repeating-linear-gradient(transparent 0 20px,#0a2a66 20px 21px);line-height:21px}
  .terms{margin:0;padding:0;list-style:none;font-size:11px;font-weight:bold;line-height:1.45;counter-reset:t}
  .terms li{display:flex;gap:8px;align-items:flex-start;margin:2px 0;counter-increment:t}
  .terms li:before{content:counter(t);flex:none;width:19px;height:19px;border-radius:50%;background:#1f6fd6;color:#fff;display:inline-flex;align-items:center;justify-content:center;font-size:11px;margin-top:1px}
  .amt{display:inline-block;min-width:60px;border:1.3px solid #0a2a66;border-radius:8px;height:17px;vertical-align:middle;padding:0 6px;text-align:center}
  .sig .f{min-height:26px}
  .sig h3{margin:0 0 4px;font-size:13px}
  .ft{margin:auto -7mm 0;background:linear-gradient(180deg,#14418f,#082256);color:#fff;border-radius:18px 18px 0 0;padding:10px calc(7mm + 16px);display:flex;align-items:center;gap:14px}
  .ft .tx{flex:1;display:flex;flex-direction:column;gap:7px;font-weight:bold;font-size:13px}
  .ft .tx div{display:flex;align-items:center;gap:14px;flex-wrap:wrap}
  .ft .ph{direction:ltr;font-size:14px}
  .ft .ic{display:inline-flex;width:20px;height:20px;border-radius:50%;background:#fff;color:#0a2a66;align-items:center;justify-content:center;font-size:11px;margin-inline-end:6px}
  .ft img{width:24mm;height:24mm;background:#fff;padding:2px;border-radius:6px;image-rendering:pixelated}`

export function printRepairReceipt(d: RepairDoc) {
  const e = escapeHtml
  const f = (v: string | null | undefined) => `<span class="f">${v ? e(v) : '&nbsp;'}</span>`
  const acc = d.accessories ?? ''
  const ACC: [string, string][] = [['الشاحن', 'شاحن'], ['الكفر', 'كفر'], ['كابل البيانات', 'كابل'], ['شريحة الاتصال', 'شريحة'], ['السماعة', 'سماع'], ['أخرى', '']]
  const hit = ACC.slice(0, 5).map(([, k]) => acc.includes(k))
  const other = acc && !hit.some(Boolean) ? acc : ''
  const box = (on: boolean) => `<span class="bx">${on ? '✓' : ''}</span>`
  const accHtml = ACC.map(([label], i) => i < 5
    ? `<label>${box(hit[i])}${label}</label>`
    : `<label>${box(!!other)}${label}: <span class="f" style="min-width:60px">${other ? e(other) : '&nbsp;'}</span></label>`).join('')
  const day = formatCairo(d.received_at).split(/[،,]/)[0]
  const due = d.due_at ? formatCairo(d.due_at).split(/[،,]/)[0] : ''
  const serial = [d.serial, d.imei1].filter(Boolean).join(' / ')
  const warranty = d.warranty_days || 14
  const qr = `<img src="${QR}" alt="QR">`
  printDocument(`إيصال صيانة ${d.number}`, `
  <div class="pg">
    <div class="hd">
      <img class="logo" src="${LOGO}" alt="Phone Store">
      <div class="t">إيصال استلام جهاز صيانة</div>
    </div>
    <div class="no"><b>رقم الإيصال</b><span>${e(d.number)}</span></div>
    <div class="ln">
      <div>تاريخ الاستلام: ${f(day)}</div><div>تاريخ التسليم: ${f(due)}</div>
      <div>اسم العميل: ${f(d.customer_name)}</div><div>تليفون العميل: ${f(d.customer_phone)}</div>
      <div>ماركة الجهاز: ${f('')}</div><div>الرقم المسلسل: ${f(serial)}</div>
    </div>
    <div class="row">
      <div class="card"><h3>بيانات العميل</h3>
        <div class="ln1">اسم العميل: ${f(d.customer_name)}</div>
        <div class="ln1">رقم الهاتف: ${f(d.customer_phone)}</div>
        <div class="ln1">وسيلة تواصل أخرى: ${f('')}</div></div>
      <div class="card"><h3>بيانات الجهاز</h3>
        <div class="ln1">الموديل: ${f(d.device_model)}</div>
        <div class="ln1">السعة / الإصدار: ${f('')}</div>
        <div class="ln1">اللون: ${f('')}</div></div>
    </div>
    <div class="card wide grow"><h3>وصف العطل</h3>
      <div class="desc">${e(d.complaint)}${d.intake_condition ? ` — حالة الاستلام: ${e(d.intake_condition)}` : ''}</div></div>
    <div class="row">
      <div class="card y"><h3>تسليم كلمة المرور</h3>
        <div class="row" style="gap:8px;align-items:flex-start">
          <div>
            <label class="ln1" style="gap:6px">${box(false)}تم تسليم كلمة المرور الخاصة بالجهاز</label>
            <div class="ln1">كلمة المرور: ${f('')}</div>
            <div class="note">ملاحظة: تستخدم كلمة المرور فقط لأغراض الصيانة والفحص الفني، ونحافظ على سرية كلمة لبيانات العميل.</div>
          </div>
          <div style="flex:none;text-align:center;font-weight:bold;font-size:10.5px">نمط فتح الشاشة (Pattern)<div class="pat">${'<i></i>'.repeat(9)}</div></div>
        </div></div>
      <div class="card"><h3>الإكسسوارات المستلمة مع الجهاز</h3><div class="ck">${accHtml}</div></div>
    </div>
    <div class="row">
      <div class="card"><h3>تقرير الفحص الفني</h3><div class="ck one">
        <label>${box(false)}تم إصلاح العطل الموضح بالجهاز ويعمل بحالة جيدة.</label>
        <label>${box(false)}لم يتم إصلاح العطل للأسباب التالية: ${f('')}</label>
        <label>${box(false)}ملاحظة مسؤول الإصلاح: ${f('')}</label>
        <label>مسؤول الإصلاح: ${f('')} تاريخ الإصلاح: ${f('')}</label></div></div>
      <div class="card"><h3>حالة الصيانة</h3><div class="ck one">
        <label>${box(false)}قيد الفحص</label><label>${box(false)}قيد الإصلاح</label>
        <label>${box(false)}تم الإصلاح</label><label>${box(false)}جاهز للتسليم</label></div>
        ${d.quote_total != null && toMinor(d.quote_total) > 0 ? `<div class="ln1" style="margin-top:6px">قيمة الصيانة: ${f(money(d.quote_total))}</div>` : ''}</div>
    </div>
    <div class="card wide"><h3>شروط الضمان</h3>
      <ol class="terms">
        <li><span>يتم الإصلاح دون الرجوع للعميل إذا كانت التكلفة لا تتعدى <span class="amt"></span> جنيه.</span></li>
        <li><span>يتم استلام الجهاز بدون البطارية أو الشاحن أو الشريحة أو كارت الذاكرة.</span></li>
        <li><span>نحن غير مسؤولين عن فقدان البيانات الموجودة على الجهاز، لذا يجب أن تتم عملية الصيانة مع الحفاظ على خصوصية البيانات في حالة إتاحة الجهاز لأي SOFTWARE.</span></li>
        <li><span>لا يتم استرجاع الجهاز أو تعويضه في حالة فقدان أي إكسسوار صادر من مركز الصيانة.</span></li>
        <li><span>إذا لم يستلم العميل الجهاز خلال 30 يومًا من تاريخ الاستلام يعتبر الإيصال لاغيًا بعد هذه المدة.</span></li>
        <li><span>يحق للمركز الرجوع لجهاز الصيانة خلال ${warranty} يومًا من تاريخ الاستلام في حالة وجود أي شكوى في قطع الغيار أو الإصلاح الذي تم بالجهاز الخاص به.</span></li>
        <li><span>يقر العميل أنه اطلع بعناية على الشروط أعلاه ويوافق على ما ورد به.</span></li>
      </ol></div>
    <div class="row sig">
      <div class="card"><h3>توقيع مسؤول الاستلام</h3>${f('')}</div>
      <div class="card"><h3>توقيع العميل</h3>${f('')}</div>
    </div>
    <div class="ft">
      <div class="tx">
        <div><span><span class="ic">⌖</span><span dir="ltr">${e(STORE_ADDRESS)}</span></span><span><span class="ic">f</span>Phone Store</span></div>
        <div class="ph"><span><span class="ic">☎</span>${STORE_PHONES[0]}</span><span>${STORE_PHONES[1]}</span><span>${SUPPORT_PHONE}</span></div>
      </div>
      ${qr}
    </div>
  </div>`, { footer: 'repair', branded: REPAIR_CSS, paper: 'A4', kind: 'doc' })
}

export type TradeDoc = {
  trade_no: string; created_at: string; product: string; serial: string; price: string | number
  seller_name: string; seller_phone: string | null; condition_note: string | null
}
/** The national id is written by hand on the printed contract: it is kept apart in the database and is not read by this screen. */
export function printTradeInContract(d: TradeDoc) {
  printDocument(`عقد شراء ${d.trade_no}`, `
    <h1>عقد شراء جهاز مستعمل <bdi>${escapeHtml(d.trade_no)}</bdi></h1>
    <p class="muted">${escapeHtml(formatCairo(d.created_at))}</p>
    <table>
      ${row('البائع', d.seller_name)}
      ${d.seller_phone ? row('موبايل البائع', d.seller_phone) : ''}
      <tr><th style="width:40%">الرقم القومي للبائع</th><td>&nbsp;</td></tr>
      ${row('الجهاز', d.product)}
      ${row('السيريال / IMEI', d.serial)}
      ${d.condition_note ? row('حالة الجهاز', d.condition_note) : ''}
      ${row('الثمن المدفوع', money(d.price))}
    </table>
    <p>أقر أنا البائع بأن الجهاز المذكور ملكي، وليس مسروقًا أو مرهونًا، وأنني بعته للمحل بالثمن المذكور وتسلمته كاملًا.</p>
    <div class="sign"><span>توقيع البائع: ____________</span><span>توقيع المستلم: ____________</span></div>`, { footer: 'tradein' })
}
