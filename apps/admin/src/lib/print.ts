import { getPrinterConfig, kickDrawer, printerFor, selectPrinter, type PrintKind } from './printers'

export const escapeHtml = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

type PrintStore = {
  store_name: string; phone: string; address: string; tax_number: string; paper: string
  footer_sale: string; footer_return: string; footer_repair: string; footer_installment: string
  footer_wallet: string; footer_bill: string; footer_tradein: string
}
export type PrintFooter = 'sale' | 'return' | 'repair' | 'installment' | 'wallet' | 'bill' | 'tradein'

let store: PrintStore | null = null
/** Set once by useStoreSettings (lib/store.ts). Until then documents print without the store header. */
export function setPrintStore(s: PrintStore) { store = s }
export const getPrintStoreName = () => store?.store_name ?? ''

const PAGE: Record<string, { size: string; margin: string; narrow: boolean }> = {
  '58mm': { size: '58mm auto', margin: '3mm', narrow: true },
  '80mm': { size: '80mm auto', margin: '4mm', narrow: true },
  A5: { size: 'A5', margin: '10mm', narrow: false },
  A4: { size: 'A4', margin: '14mm', narrow: false },
}

/**
 * Prints an RTL document through a hidden iframe (no popup, so popup blockers cannot stop it).
 * The store name, phone, address and tax number from the settings are added on top, and the footer text
 * of the given document type at the bottom, only when `opts.footer` is given (receipts and invoices).
 * Without it the document prints plain on A4 as before (labels, lists, reports). `opts.paper` forces a size.
 */
export function printDocument(title: string, bodyHtml: string, opts: { footer?: PrintFooter; paper?: string; kind?: PrintKind; /** branded layout: the document draws its own header and footer, plus its own css */ branded?: string } = {}): Promise<void> {
  const frame = document.createElement('iframe')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = 'position:fixed;inset-inline-end:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const doc = frame.contentDocument
  if (!doc) { frame.remove(); return Promise.resolve() }
  const receipt = !!opts.footer
  const page = PAGE[opts.paper ?? (receipt ? store?.paper : undefined) ?? 'A4'] ?? PAGE.A4
  const head = receipt && store?.store_name && opts.branded === undefined
    ? `<header class="store"><strong>${escapeHtml(store.store_name)}</strong>${
        [store.phone, store.address, store.tax_number && `الرقم الضريبي: ${store.tax_number}`].filter(Boolean)
          .map((t) => `<div class="muted">${escapeHtml(t)}</div>`).join('')}</header>`
    : ''
  const footText = opts.footer && store ? store[`footer_${opts.footer}`] : ''
  const foot = footText && opts.branded === undefined ? `<footer class="foot">${escapeHtml(footText)}</footer>` : ''
  doc.open()
  doc.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  ${receipt || opts.paper ? `@page{size:${page.size};margin:${page.margin}}` : ''}
  body{font-family:Tahoma,Arial,sans-serif;margin:${page.narrow ? '0' : '24px'};color:#111;font-size:${page.narrow ? '11px' : '13px'}}
  h1{font-size:${page.narrow ? '14px' : '20px'};margin:0 0 4px} .muted{color:#555;font-size:${page.narrow ? '10px' : '12px'}}
  table{width:100%;border-collapse:collapse;margin:${page.narrow ? '8px' : '16px'} 0} th,td{border:1px solid #bbb;padding:${page.narrow ? '3px' : '8px'};text-align:start;font-size:${page.narrow ? '10px' : '13px'}}
  th{background:#f2f2f2} .total{font-size:${page.narrow ? '13px' : '16px'};font-weight:bold;text-align:end}
  .sign{display:flex;justify-content:space-between;margin-top:48px;font-size:12px}
  .store{text-align:center;border-bottom:1px dashed #999;padding-bottom:6px;margin-bottom:8px} .store strong{font-size:${page.narrow ? '15px' : '20px'}}
  .foot{text-align:center;border-top:1px dashed #999;margin-top:10px;padding-top:6px;font-size:${page.narrow ? '10px' : '12px'};color:#333;white-space:pre-wrap}
  ${opts.branded ?? ''}
</style></head><body>${head}${bodyHtml}${foot}</body></html>`)
  doc.close()
  const kind: PrintKind = opts.kind ?? (receipt ? 'receipt' : 'doc')
  const cfg = getPrinterConfig()
  if (cfg.simulate) { frame.remove(); return showSimulatedPaper(title, kind, printerFor(kind, cfg), page.size, doc.documentElement.outerHTML, opts.footer === 'sale' && cfg.openDrawer) }
  // Resolves once the print dialog is closed (print() blocks until then), so several jobs can run one after another.
  return new Promise<void>((resolve) => {
    const go = async () => {
      const target = printerFor(kind, cfg)
      // With the bridge running, the right USB printer becomes the default first; Chrome's --kiosk-printing then prints with no dialog.
      if (target) await selectPrinter(target)
      // Logo and QR must be loaded AND decoded before the page goes to the printer, or Chrome prints them blank.
      await Promise.all(Array.from(doc.images).map(async (im) => {
        if (!im.complete) await new Promise((r) => { im.onload = im.onerror = () => r(null) })
        try { await im.decode() } catch { /* a broken image just prints as broken */ }
      }))
      await new Promise((r) => setTimeout(r, 150))
      frame.contentWindow?.focus(); frame.contentWindow?.print(); setTimeout(() => frame.remove(), 2000)
      if (opts.footer === 'sale' && cfg.openDrawer) void kickDrawer()
      resolve()
    }
    if (doc.readyState === 'complete') void go()
    else frame.onload = () => void go()
  })
}

/** Store simulation: shows the paper on screen as the target printer would receive it, and logs the job. */
export type SimJob = { at: string; title: string; kind: PrintKind; printer: string; drawer: boolean }
export const simulatedJobs: SimJob[] = []
function showSimulatedPaper(title: string, kind: PrintKind, printer: string, size: string, html: string, drawer: boolean): Promise<void> {
  simulatedJobs.unshift({ at: new Date().toLocaleTimeString('en-GB'), title, kind, printer: printer || 'A4 (dialog)', drawer })
  const width = size.startsWith('58') ? 220 : size.startsWith('80') ? 302 : size.startsWith('A5') ? 560 : 794
  const w = kind === 'label' ? 260 : width
  return new Promise<void>((resolve) => {
    const o = document.createElement('div')
    o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'محاكاة الطباعة')
    o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;flex-direction:column;align-items:center;padding:16px;gap:8px;overflow:auto'
    const bar = document.createElement('div')
    bar.style.cssText = 'color:#fff;font:13px Tahoma,Arial;display:flex;gap:12px;align-items:center'
    bar.textContent = `${printer || 'طابعة المتصفح'} — ${title}${drawer ? ' — فتح الدرج' : ''}`
    const close = document.createElement('button')
    close.textContent = 'إغلاق'; close.style.cssText = 'padding:4px 12px;border-radius:8px;border:0;cursor:pointer'
    bar.appendChild(close)
    const paper = document.createElement('iframe')
    paper.srcdoc = html; paper.style.cssText = `width:${w}px;min-height:70vh;flex:1;border:0;background:#fff;box-shadow:0 8px 30px rgba(0,0,0,.4)`
    close.onclick = () => { o.remove(); resolve() }
    o.append(bar, paper); document.body.appendChild(o)
  })
}
