// Pure helpers for the assistant's owner tasks: map spreadsheet columns to product fields, fill unique SKUs,
// and turn a sentence into product-list filters. No network here; the AI only suggests, the checks live here and in the database.
import { IMPORT_COLUMNS } from './catalog'

export type FieldKey = (typeof IMPORT_COLUMNS)[number]['key']
export const FIELD_KEYS = IMPORT_COLUMNS.map((c) => c.key)

export const FIELD_INFO: Record<string, { ar: string; required?: boolean; hint: string; syn: string[] }> = {
  name: { ar: 'اسم المنتج', required: true, hint: 'مثال: iPhone 15 Pro', syn: ['اسم المنتج', 'اسم الصنف', 'المنتج', 'الصنف', 'الاسم', 'اسم', 'الموديل', 'name', 'product', 'product name', 'item', 'item name', 'title', 'model'] },
  price: { ar: 'سعر البيع', required: true, hint: 'رقم بالجنيه', syn: ['سعر البيع', 'السعر', 'سعر', 'سعر التجزئة', 'price', 'selling price', 'sale price', 'retail', 'retail price', 'rrp'] },
  sku: { ar: 'SKU (كود الصنف)', hint: 'لو فاضي المساعد بيولّده فريد', syn: ['sku', 'كود الصنف', 'الكود', 'كود', 'item code', 'product code', 'code', 'part number'] },
  category: { ar: 'القسم', hint: 'موبايلات، إكسسوارات… (بيتعمل لو مش موجود)', syn: ['القسم', 'الفئة', 'التصنيف', 'النوع', 'category', 'type', 'group'] },
  brand: { ar: 'العلامة التجارية', hint: 'Apple، Samsung…', syn: ['العلامة التجارية', 'العلامة', 'الماركة', 'الشركة', 'brand', 'make', 'manufacturer', 'vendor'] },
  barcode: { ar: 'الباركود', hint: 'لو فاضي ممكن يتولّد باركود داخلي', syn: ['الباركود', 'باركود', 'barcode', 'ean', 'upc', 'gtin'] },
  color: { ar: 'اللون', hint: 'أسود، Titanium…', syn: ['اللون', 'لون', 'color', 'colour'] },
  storage: { ar: 'السعة', hint: '128GB', syn: ['السعة', 'المساحة', 'التخزين', 'storage', 'capacity', 'memory', 'size'] },
  condition: { ar: 'الحالة', hint: 'جديد / مستعمل / مجدد', syn: ['الحالة', 'condition', 'state'] },
  wholesale_price: { ar: 'سعر الجملة', hint: 'رقم', syn: ['سعر الجملة', 'الجملة', 'wholesale', 'wholesale price'] },
  cost: { ar: 'التكلفة', hint: 'سعر الشراء', syn: ['التكلفة', 'سعر الشراء', 'سعر التكلفة', 'تكلفة', 'cost', 'purchase price', 'buy price', 'unit cost'] },
  reorder_level: { ar: 'حد إعادة الطلب', hint: 'رقم صحيح', syn: ['حد إعادة الطلب', 'حد الطلب', 'الحد الادنى', 'reorder', 'reorder level', 'min stock', 'min qty'] },
  warranty_months: { ar: 'الضمان (شهور)', hint: 'رقم صحيح', syn: ['الضمان', 'مدة الضمان', 'الضمان شهور', 'warranty', 'warranty months'] },
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'
const latinDigits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))

export function headerKey(s: string) {
  return latinDigits(s).toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^a-z0-9\u0621-\u064a]+/g, ' ').trim()
}

/** Local guess: header text -> product field (or null). Exact synonym first, then the longest synonym contained in the header. */
export function autoMapHeaders(headers: string[]): (string | null)[] {
  const syn = FIELD_KEYS.flatMap((k) => FIELD_INFO[k].syn.map((s) => ({ k, s: headerKey(s) })))
  const used = new Set<string>()
  const out: (string | null)[] = headers.map(() => null)
  const take = (i: number, k: string) => { if (!used.has(k)) { out[i] = k; used.add(k) } }
  headers.forEach((h, i) => { const hk = headerKey(h); const m = syn.find((x) => x.s === hk); if (m) take(i, m.k) })
  headers.forEach((h, i) => {
    if (out[i]) return
    const hk = ` ${headerKey(h)} `
    const m = syn.filter((x) => x.s.length >= 3 && hk.includes(` ${x.s} `)).sort((a, b) => b.s.length - a.s.length)[0]
    if (m) take(i, m.k)
  })
  return out
}

const CONDITION: Record<string, string> = {
  new: 'new', جديد: 'new', جديده: 'new', used: 'used', مستعمل: 'used', استعمال: 'used', refurbished: 'refurbished', renewed: 'refurbished', مجدد: 'refurbished',
}
const COLOR_CODE: Record<string, string> = {
  اسود: 'BLK', ابيض: 'WHT', ازرق: 'BLU', احمر: 'RED', اخضر: 'GRN', ذهبي: 'GLD', فضي: 'SLV', رمادي: 'GRY', بنفسجي: 'PRP', وردي: 'PNK', برتقالي: 'ORG', اصفر: 'YLW', تيتانيوم: 'TIT',
}

export function cleanNumber(s: string) {
  const t = latinDigits(s).replace(/[,٬\s]/g, '').replace(/[^0-9.]/g, '').replace(/^\.+|\.+$/g, '')
  return /^[0-9]+(\.[0-9]+)?$/.test(t) ? t : ''
}

/** Table (header row + body) + column->field mapping -> import rows (strings, same shape the import RPC takes). */
export function buildRows(table: string[][], mapping: (string | null)[]) {
  const [, ...body] = table
  return body.map((cells) => {
    const o: Record<string, string> = {}
    mapping.forEach((k, i) => { if (k) o[k] = (cells[i] ?? '').trim() })
    for (const k of ['price', 'wholesale_price', 'cost', 'reorder_level', 'warranty_months']) if (o[k] !== undefined) o[k] = cleanNumber(o[k]) || (o[k] === '' ? '' : o[k])
    if (o.reorder_level) o.reorder_level = String(Math.round(Number(o.reorder_level)))
    if (o.warranty_months) o.warranty_months = String(Math.round(Number(o.warranty_months)))
    if (o.condition) o.condition = CONDITION[headerKey(o.condition)] ?? o.condition
    return o
  }).filter((o) => Object.values(o).some((v) => v !== ''))
}

const latin = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '')

/** Unique SKU per row that has none: BRAND-MODEL-STORAGE-COLOR, then -2, -3 on a clash (file or database). Returns how many were made. */
export function fillSkus(rows: Record<string, string>[], existing: Iterable<string>) {
  const taken = new Set([...existing].map((s) => s.toLowerCase()))
  rows.forEach((r) => { if (r.sku) taken.add(r.sku.toLowerCase()) })
  let made = 0
  for (const r of rows) {
    if (r.sku) continue
    const brand = latin(r.brand ?? '').toUpperCase().slice(0, 4)
    const words = (r.name ?? '').split(/\s+/).map(latin).filter(Boolean)
    const model = words.filter((w) => /[0-9]/.test(w) || w.length > 1).map((w) => w.toUpperCase()).slice(0, 3).join('').slice(0, 12)
    const storage = latin(r.storage ?? '').toUpperCase().slice(0, 6)
    const ck = headerKey(r.color ?? '')
    const color = COLOR_CODE[ck] ?? latin(r.color ?? '').toUpperCase().slice(0, 3)
    const base = [brand, model, storage, color].filter(Boolean).join('-') || 'ITEM'
    let sku = base, n = 1
    while (taken.has(sku.toLowerCase())) sku = `${base}-${++n}`
    taken.add(sku.toLowerCase())
    r.sku = sku
    made++
  }
  return made
}

// ---------- filters ----------
export type ProductFilter = {
  search?: string
  category?: string
  brand?: string
  status?: 'active' | 'draft' | 'inactive'
  stock?: 'in' | 'out' | 'low'
  condition?: 'new' | 'used' | 'refurbished'
  minPrice?: number
  maxPrice?: number
}

/** Accepts anything (model output, URL) and keeps only valid, size-limited fields. */
export function sanitizeFilter(x: unknown): ProductFilter {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  const f: ProductFilter = {}
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : undefined)
  const price = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e9 ? v : undefined)
  const s = str(o.search), c = str(o.category), b = str(o.brand), mn = price(o.minPrice), mx = price(o.maxPrice)
  if (s) f.search = s
  if (c) f.category = c
  if (b) f.brand = b
  if (o.status === 'active' || o.status === 'draft' || o.status === 'inactive') f.status = o.status
  if (o.stock === 'in' || o.stock === 'out' || o.stock === 'low') f.stock = o.stock
  if (o.condition === 'new' || o.condition === 'used' || o.condition === 'refurbished') f.condition = o.condition
  if (mn !== undefined) f.minPrice = mn
  if (mx !== undefined) f.maxPrice = mx
  return f
}

export const filterIsEmpty = (f: ProductFilter) => Object.keys(f).length === 0

const pick = (list: string[], text: string) => list.find((x) => x && headerKey(text).includes(headerKey(x)) && headerKey(x).length >= 2)

/** Offline filter reader for common phrasing. The assistant asks the AI only when this finds nothing. */
export function parseFilterLocal(q: string, lists: { categories: string[]; brands: string[] }): ProductFilter {
  const t = headerKey(q)
  const f: ProductFilter = {}
  if (/(^| )(ال)?(مستعمل|مستعمله|used)( |$)/.test(t)) f.condition = 'used'
  else if (/(^| )(ال)?(مجدد|مجدده|refurbished)( |$)/.test(t)) f.condition = 'refurbished'
  else if (/(^| )(ال)?(جديد|جديده)( |$)/.test(t)) f.condition = 'new'
  if (/(قليل|قرب (ي|ت)خلص|قرب (ي|ت)نتهي|ناقص|نواقص|low stock)/.test(t)) f.stock = 'low'
  else if (/(خلص|خالص|منتهي|نفذ|نفد|مفيش مخزون|out of stock)/.test(t)) f.stock = 'out'
  else if (/(متاح|متوفر|موجود)/.test(t)) f.stock = 'in'
  if (/(مخفي|غير نشط|موقوف|inactive)/.test(t)) f.status = 'inactive'
  else if (/(مسوده|غير منشور|draft)/.test(t)) f.status = 'draft'
  const max = /(?:اقل من|اقل|تحت|لحد|حتي|max|under|below)\s*([0-9][0-9.,]*)/.exec(t)
  const min = /(?:اكتر من|اكثر من|اعلي من|فوق|اكبر من|min|over|above)\s*([0-9][0-9.,]*)/.exec(t)
  if (max) f.maxPrice = Number(cleanNumber(max[1]))
  if (min) f.minPrice = Number(cleanNumber(min[1]))
  const cat = pick(lists.categories, q), brand = pick(lists.brands, q)
  if (cat) f.category = cat
  if (brand) f.brand = brand
  return sanitizeFilter(f)
}

export function describeFilter(f: ProductFilter) {
  const p: string[] = []
  if (f.category) p.push(`القسم: ${f.category}`)
  if (f.brand) p.push(`العلامة: ${f.brand}`)
  if (f.condition) p.push(`الحالة: ${{ new: 'جديد', used: 'مستعمل', refurbished: 'مجدد' }[f.condition]}`)
  if (f.stock) p.push(`المخزون: ${{ in: 'متاح', out: 'خلصان', low: 'قرب يخلص' }[f.stock]}`)
  if (f.status) p.push(`الظهور: ${{ active: 'منشور', draft: 'مسودة', inactive: 'موقوف' }[f.status]}`)
  if (f.minPrice !== undefined) p.push(`السعر من ${f.minPrice}`)
  if (f.maxPrice !== undefined) p.push(`السعر حتى ${f.maxPrice}`)
  if (f.search) p.push(`بحث: ${f.search}`)
  return p.join(' • ')
}
