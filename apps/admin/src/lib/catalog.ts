import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { escapeHtml, getPrintStoreName, printDocument } from './print'

export const FIELD_KIND = { short: 'نص قصير', long: 'نص طويل', number: 'رقم', yesno: 'نعم / لا', list: 'قائمة اختيارات' } as const
export type FieldKind = keyof typeof FIELD_KIND
export type CategoryField = {
  id: string
  category_id: string
  label: string
  kind: FieldKind
  required: boolean
  internal: boolean
  options: string[] | null
  sort_order: number
}

export const TRACKING_AR = { none: 'بدون تتبع', imei: 'IMEI (15 رقم)', serial: 'سيريال داخلي' } as const

export function useCategoryFields() {
  return useQuery({
    queryKey: ['category-fields'],
    queryFn: async () => {
      const { data, error } = await supabase.from('category_fields').select('*').order('sort_order').order('created_at')
      if (error) throw error
      return data as CategoryField[]
    },
  })
}

export function useUnits() {
  return useQuery({
    queryKey: ['units'],
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await supabase.from('units').select('name').order('sort_order')
      if (error) throw error
      return (data as { name: string }[]).map((u) => u.name)
    },
  })
}

/** Small CSV reader: quotes, doubled quotes, commas and line breaks inside quotes. Strips a leading BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  const src = text.replace(/^﻿/, '')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((x) => x.trim() !== '')) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell)
  if (row.some((x) => x.trim() !== '')) rows.push(row)
  return rows
}

/** Column titles used by the CSV export and accepted by the import (Arabic or English). */
export const IMPORT_COLUMNS: { key: string; ar: string }[] = [
  { key: 'name', ar: 'اسم المنتج' }, { key: 'category', ar: 'القسم' }, { key: 'brand', ar: 'العلامة' },
  { key: 'sku', ar: 'SKU' }, { key: 'barcode', ar: 'الباركود' }, { key: 'color', ar: 'اللون' }, { key: 'storage', ar: 'السعة' },
  { key: 'condition', ar: 'الحالة' }, { key: 'price', ar: 'سعر البيع' }, { key: 'wholesale_price', ar: 'سعر الجملة' },
  { key: 'cost', ar: 'التكلفة' }, { key: 'reorder_level', ar: 'حد إعادة الطلب' }, { key: 'warranty_months', ar: 'الضمان (شهور)' },
]
/** Import error codes from the database, in Arabic. */
export const ERROR_AR: Record<string, string> = {
  'sku and name required': 'الاسم و SKU مطلوبان',
  'text too long': 'نص أطول من المسموح',
  'duplicate sku in file': 'SKU مكرر داخل الملف',
  'invalid condition': 'الحالة غير صحيحة (جديد / مستعمل / مجدد)',
  'invalid price': 'سعر البيع غير صحيح',
  'invalid wholesale price': 'سعر الجملة غير صحيح',
  'invalid cost': 'التكلفة غير صحيحة',
  'invalid number': 'رقم غير صحيح (حد الطلب أو الضمان)',
  'barcode used by another item': 'الباركود مستخدم لصنف آخر',
  'sku belongs to another product': 'هذا الـ SKU تابع لمنتج باسم مختلف',
}
const CONDITION_FROM_AR: Record<string, string> = { 'جديد': 'new', 'مستعمل': 'used', 'مجدد': 'refurbished' }

export function rowsFromCsv(text: string): Record<string, string>[] {
  const [head, ...body] = parseCsv(text)
  if (!head) return []
  const idx = head.map((h) => {
    const t = h.trim().toLowerCase()
    return IMPORT_COLUMNS.find((c) => c.key === t || c.ar.toLowerCase() === t)?.key ?? null
  })
  return body.map((cells) => {
    const o: Record<string, string> = {}
    idx.forEach((k, i) => { if (k) o[k] = (cells[i] ?? '').trim() })
    if (o.condition && CONDITION_FROM_AR[o.condition]) o.condition = CONDITION_FROM_AR[o.condition]
    return o
  })
}

// ---------- EAN-13 bars (for labels) ----------
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111']
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100']
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

export function isEan13(code: string) {
  if (!/^[0-9]{13}$/.test(code)) return false
  let s = 0
  for (let i = 0; i < 12; i++) s += Number(code[i]) * (i % 2 === 0 ? 1 : 3)
  return (10 - (s % 10)) % 10 === Number(code[12])
}

export function ean13Svg(code: string, height = 34) {
  const p = PARITY[Number(code[0])]
  let bits = '101'
  for (let i = 1; i <= 6; i++) bits += (p[i - 1] === 'L' ? L : G)[Number(code[i])]
  bits += '01010'
  for (let i = 7; i <= 12; i++) bits += R[Number(code[i])]
  bits += '101'
  let rects = ''
  for (let i = 0; i < bits.length; i++) if (bits[i] === '1') rects += `<rect x="${i}" y="0" width="1" height="${height}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bits.length} ${height}" preserveAspectRatio="none" style="width:100%;height:${height * 0.6}px" shape-rendering="crispEdges">${rects}</svg>`
}

// ---------- Code 128 bars (any code that is not EAN-13: short numeric codes, SKUs) ----------
// Bar/space widths of the 107 symbols (0-102 data, 103-105 start A/B/C, 106 stop).
const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 ' +
  '231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 ' +
  '431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 ' +
  '114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 ' +
  '211214 211232 2331112').split(' ')

/** Symbol values for a code: Set C (digit pairs) for numeric codes, Set B otherwise. Null if it cannot be encoded. */
export function code128Values(code: string): number[] | null {
  if (!code || code.length > 40 || !/^[\x20-\x7e]+$/.test(code)) return null
  const v: number[] = []
  if (/^[0-9]{4,}$/.test(code)) {
    let i = 0
    if (code.length % 2 === 1) { v.push(104, code.charCodeAt(0) - 32, 99); i = 1 } else v.push(105)
    for (; i < code.length; i += 2) v.push(Number(code.slice(i, i + 2)))
  } else {
    v.push(104)
    for (const ch of code) v.push(ch.charCodeAt(0) - 32)
  }
  let sum = v[0]
  for (let i = 1; i < v.length; i++) sum += v[i] * i
  v.push(sum % 103, 106)
  return v
}

/** Code 128 as a module string ("1" bar, "0" space), without quiet zones. */
export function code128Bits(code: string): string | null {
  const v = code128Values(code)
  if (!v) return null
  return v.map((s) => [...C128[s]].map((w, i) => (i % 2 === 0 ? '1' : '0').repeat(Number(w))).join('')).join('')
}

function barsSvg(bits: string, heightMm: number) {
  const quiet = 10 // modules of white on each side so scanners can find the edges
  let rects = ''
  for (let i = 0; i < bits.length; i++) if (bits[i] === '1') rects += `<rect x="${i + quiet}" y="0" width="1" height="10"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bits.length + quiet * 2} 10" preserveAspectRatio="none" style="display:block;width:100%;height:${heightMm}mm" shape-rendering="crispEdges">${rects}</svg>`
}

function ean13Bits(code: string) {
  const p = PARITY[Number(code[0])]
  let bits = '101'
  for (let i = 1; i <= 6; i++) bits += (p[i - 1] === 'L' ? L : G)[Number(code[i])]
  bits += '01010'
  for (let i = 7; i <= 12; i++) bits += R[Number(code[i])]
  return bits + '101'
}

/** Bars for any code: EAN-13 when it is a valid EAN-13, Code 128 otherwise. Empty string if it cannot be drawn. */
export function barcodeSvg(code: string, heightMm: number) {
  const bits = isEan13(code) ? ean13Bits(code) : code128Bits(code)
  return bits ? barsSvg(bits, heightMm) : ''
}

/** Price text for a label: Latin digits (the printer font has no Arabic-Indic digits, they print as diamonds). */
export const labelPrice = (v: string | number) => `${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })} EGP`

export type LabelItem = { name: string; detail: string; price: string; barcode: string; copies: number }
export const LABEL_SIZES = { '50x28': [50, 28], '58x40': [58, 40], '50x40': [50, 40], '38x25': [38, 25] } as const
export type LabelSize = keyof typeof LABEL_SIZES
export const isLabelSize = (s: unknown): s is LabelSize => typeof s === 'string' && s in LABEL_SIZES

/** Splits labels into one group per paper size: the item's own size, else the fallback. Keeps first-seen order. */
export function groupLabelsBySize<T extends { size?: string | null }>(items: T[], fallback: LabelSize) {
  const groups = new Map<LabelSize, T[]>()
  for (const it of items) {
    const size = isLabelSize(it.size) ? it.size : fallback
    groups.set(size, [...(groups.get(size) ?? []), it])
  }
  return [...groups].map(([size, list]) => ({ size, items: list }))
}

/** One print job per paper size; between jobs the user is asked to load the next label roll. */
export async function printLabelGroups(groups: { size: LabelSize; items: LabelItem[] }[]) {
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i]
    if (i > 0 && !confirm(`جهّز ورق الملصقات مقاس ${g.size} مم ثم اضغط موافق للطباعة (${g.items.length} صنف).`)) return
    await printLabels(g.items, g.size)
  }
}

/**
 * One label per copy; the browser print dialog picks the printer and paper.
 * Layout: store name, price and code on one row, the bars, then the item name.
 */
export function printLabels(items: LabelItem[], size: LabelSize, storeName = getPrintStoreName()): Promise<void> {
  const [w, h] = LABEL_SIZES[size]
  const barMm = Math.round(h * 0.36 * 10) / 10
  const html = items.flatMap((it) => Array.from({ length: Math.max(1, it.copies) }, () => `
    <div class="lb" style="width:${w}mm;height:${h}mm">
      ${storeName ? `<div class="st">${escapeHtml(storeName)}</div>` : ''}
      <div class="rw"><span class="pr">${escapeHtml(it.price)}</span><span class="bc">${escapeHtml(it.barcode)}</span></div>
      ${barcodeSvg(it.barcode, barMm)}
      <div class="nm" dir="auto">${escapeHtml([it.name, it.detail].filter(Boolean).join(' - '))}</div>
    </div>`)).join('')
  return printDocument('ملصقات الباركود', `<style>
    @page{size:${w}mm ${h}mm;margin:0} body{margin:0}
    .lb{box-sizing:border-box;padding:1.5mm 2mm;overflow:hidden;page-break-after:always;text-align:center;font-family:Tahoma,Arial,sans-serif}
    .st{font-size:9px;font-weight:bold;letter-spacing:.5px;line-height:1.2}
    .rw{display:flex;justify-content:space-between;align-items:baseline;direction:ltr;margin:.5mm 0 1mm}
    .pr{font-size:12px;font-weight:bold}.bc{font-size:9px;letter-spacing:1px}
    .nm{font-size:8px;line-height:1.2;max-height:2.4em;overflow:hidden;margin-top:1mm}
  </style>${html}`, { kind: 'label' })
}

export function printPriceList(rows: { name: string; detail: string; sku: string; price: string }[]) {
  const body = rows.map((r) => `<tr><td>${escapeHtml(r.name)}<div class="muted">${escapeHtml(r.detail)}</div></td><td dir="ltr">${escapeHtml(r.sku)}</td><td>${escapeHtml(r.price)}</td></tr>`).join('')
  printDocument('قائمة الأسعار', `<h1>قائمة الأسعار</h1><p class="muted">${new Date().toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo' })}</p>
    <table><thead><tr><th>الصنف</th><th>SKU</th><th>السعر</th></tr></thead><tbody>${body}</tbody></table>`)
}
