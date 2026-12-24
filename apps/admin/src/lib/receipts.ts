import { formatEGP, toMinor } from './money'
import { escapeHtml, printDocument } from './print'
import { whatsappDigits } from './repairs'
import { formatCairo } from './time'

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

const BASE = import.meta.env.BASE_URL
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
      <img src="${BASE}receipt-logo.png" alt="Phone Store">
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
      <img src="${BASE}receipt-qr.png" alt="QR">
      <div class="thx">نسعد بخدمتكم دائمًا<div class="brand">PHONE STORE</div></div>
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
export function printRepairReceipt(d: RepairDoc) {
  printDocument(`إيصال صيانة ${d.number}`, `
    <h1>إيصال استلام جهاز للصيانة <bdi>${escapeHtml(d.number)}</bdi></h1>
    <p class="muted">${escapeHtml(formatCairo(d.received_at))}</p>
    <table>
      ${row('العميل', `${d.customer_name}${d.customer_phone ? ` - ${d.customer_phone}` : ''}`)}
      ${row('الجهاز', d.device_model)}
      ${d.serial ? row('السيريال', d.serial) : ''}${d.imei1 ? row('IMEI', d.imei1) : ''}
      ${row('الشكوى', d.complaint)}
      ${row('حالة الاستلام', d.intake_condition)}
      ${d.accessories ? row('الملحقات', d.accessories) : ''}
      ${d.due_at ? row('موعد التسليم المتوقع', formatCairo(d.due_at)) : ''}
      ${d.quote_total != null && toMinor(d.quote_total) > 0 ? row('قيمة الصيانة', money(d.quote_total)) : ''}
      ${d.warranty_days ? row('ضمان الصيانة (يوم)', String(d.warranty_days)) : ''}
    </table>
    <div class="sign"><span>توقيع العميل: ____________</span><span>توقيع الموظف: ____________</span></div>`, { footer: 'repair' })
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
