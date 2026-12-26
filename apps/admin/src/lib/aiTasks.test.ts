import { describe, expect, it } from 'vitest'
import { autoMapHeaders, buildRows, cleanNumber, fillSkus, parseFilterLocal, sanitizeFilter } from './aiTasks'
import { readXlsx } from './xlsx'

// Builds a tiny .xlsx in memory: a zip with deflated XML entries (CRC is not checked by the reader).
async function deflateRaw(text: string) {
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(s).arrayBuffer())
}
async function zip(files: Record<string, string>) {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = [], central: Uint8Array[] = []
  let offset = 0
  const le = (n: number, bytes: number) => Uint8Array.from({ length: bytes }, (_, i) => (n >>> (8 * i)) & 255)
  for (const [name, text] of Object.entries(files)) {
    const nm = enc.encode(name), data = await deflateRaw(text)
    const local = Uint8Array.from([...le(0x04034b50, 4), ...le(20, 2), ...le(0, 2), ...le(8, 2), ...le(0, 4), ...le(0, 4), ...le(data.length, 4), ...le(text.length, 4), ...le(nm.length, 2), ...le(0, 2), ...nm, ...data])
    central.push(Uint8Array.from([...le(0x02014b50, 4), ...le(20, 2), ...le(20, 2), ...le(0, 2), ...le(8, 2), ...le(0, 4), ...le(0, 4), ...le(data.length, 4), ...le(text.length, 4), ...le(nm.length, 2), ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(offset, 4), ...nm]))
    parts.push(local); offset += local.length
  }
  const cd = central.flatMap((c) => [...c])
  const end = Uint8Array.from([...le(0x06054b50, 4), ...le(0, 2), ...le(0, 2), ...le(central.length, 2), ...le(central.length, 2), ...le(cd.length, 4), ...le(offset, 4), ...le(0, 2)])
  const all = Uint8Array.from([...parts.flatMap((p) => [...p]), ...cd, ...end])
  return all.buffer
}

describe('xlsx reader', () => {
  it('reads shared strings, numbers, inline text and gaps from the first sheet', async () => {
    const buf = await zip({
      'xl/workbook.xml': '<workbook><sheets><sheet name="A" sheetId="1" r:id="rId9"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId9" Target="worksheets/sheet2.xml"/></Relationships>',
      'xl/sharedStrings.xml': '<sst><si><t>اسم المنتج</t></si><si><t>سعر البيع</t></si><si><t>A &amp; B</t></si></sst>',
      'xl/worksheets/sheet2.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row>'
        + '<row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2" t="inlineStr"><is><t>x</t></is></c><c r="C2"><v>1500.5</v></c></row></sheetData></worksheet>',
    })
    expect(await readXlsx(buf)).toEqual([['اسم المنتج', '', 'سعر البيع'], ['A & B', 'x', '1500.5']])
  })
  it('rejects a file that is not a zip', async () => {
    await expect(readXlsx(new TextEncoder().encode('hello world, not a zip at all.....').buffer)).rejects.toThrow()
  })
})

describe('column mapping', () => {
  it('maps Arabic and English headers and never uses a field twice', () => {
    const m = autoMapHeaders(['Product Name', 'سعر الجملة', 'سعر البيع', 'Brand', 'اللون', 'ملاحظات', 'سعر الشراء'])
    expect(m).toEqual(['name', 'wholesale_price', 'price', 'brand', 'color', null, 'cost'])
    expect(autoMapHeaders(['السعر', 'price']).filter(Boolean)).toEqual(['price'])
  })
  it('cleans numbers and conditions', () => {
    expect(cleanNumber('١٬٥٠٠ ج.م')).toBe('1500')
    const rows = buildRows([['n', 'p', 'c'], ['A', '1,200', 'مستعمل'], ['', '', '']], ['name', 'price', 'condition'])
    expect(rows).toEqual([{ name: 'A', price: '1200', condition: 'used' }])
  })
})

describe('unique SKUs', () => {
  it('fills only the empty ones, unique against the file and the database', () => {
    const rows: Record<string, string>[] = [
      { name: 'iPhone 15 Pro', brand: 'Apple', storage: '256GB', color: 'أسود', sku: '' },
      { name: 'iPhone 15 Pro', brand: 'Apple', storage: '256GB', color: 'أسود', sku: '' },
      { name: 'كفر شفاف', sku: 'CASE-1' },
      { name: 'شاحن', sku: '' },
    ]
    expect(fillSkus(rows, ['APPL-IPHONE15PRO-256GB-BLK'])).toBe(3)
    const skus = rows.map((r) => r.sku.toLowerCase())
    expect(new Set(skus).size).toBe(4)
    expect(rows[0].sku).toBe('APPL-IPHONE15PRO-256GB-BLK-2')
    expect(rows[2].sku).toBe('CASE-1')
    expect(rows[3].sku).toBe('ITEM')
  })
})

describe('filters', () => {
  const lists = { categories: ['موبايلات', 'إكسسوارات'], brands: ['Apple', 'Samsung'] }
  it('reads common phrasing offline', () => {
    expect(parseFilterLocal('اعرض موبايلات Samsung مستعمله اقل من 5000', lists)).toEqual({ category: 'موبايلات', brand: 'Samsung', condition: 'used', maxPrice: 5000 })
    expect(parseFilterLocal('وريني الاصناف اللي قرب تخلص', lists)).toEqual({ stock: 'low' })
    expect(parseFilterLocal('اعرض الاصناف الخلصانه اكتر من 100', lists)).toEqual({ stock: 'out', minPrice: 100 })
  })
  it('drops anything invalid from model or URL output', () => {
    expect(sanitizeFilter({ stock: 'drop table', condition: 'used', minPrice: -5, maxPrice: 'x', extra: 1, search: '  ' })).toEqual({ condition: 'used' })
    expect(sanitizeFilter(null)).toEqual({})
  })
})
