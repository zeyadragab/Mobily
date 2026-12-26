// Minimal .xlsx reader (first sheet only, values as text). An .xlsx is a zip of XML files, so no library is needed.
// Hard caps keep a hostile file from eating memory: small zip, few entries, bounded unzipped size.

const MAX_UNZIPPED = 20_000_000
const MAX_ENTRIES = 200

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8)
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const reader = stream.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > MAX_UNZIPPED) { void reader.cancel(); throw new Error('الملف كبير بعد الفك.') }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

/** Reads the zip central directory and returns a lazy reader by entry name. */
function openZip(buf: Uint8Array) {
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (u32(buf, i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('الملف ليس ملف Excel صالح.')
  const count = u16(buf, eocd + 10)
  let p = u32(buf, eocd + 16)
  if (count > MAX_ENTRIES) throw new Error('ملف Excel غير مناسب.')
  const dec = new TextDecoder()
  const entries = new Map<string, { method: number; size: number; offset: number }>()
  for (let n = 0; n < count; n++) {
    if (u32(buf, p) !== 0x02014b50) throw new Error('الملف ليس ملف Excel صالح.')
    const method = u16(buf, p + 10), size = u32(buf, p + 20)
    const nameLen = u16(buf, p + 28), extraLen = u16(buf, p + 30), commentLen = u16(buf, p + 32)
    const offset = u32(buf, p + 42)
    entries.set(dec.decode(buf.subarray(p + 46, p + 46 + nameLen)), { method, size, offset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return async (name: string): Promise<string | null> => {
    const e = entries.get(name)
    if (!e) return null
    if (u32(buf, e.offset) !== 0x04034b50) throw new Error('الملف ليس ملف Excel صالح.')
    const start = e.offset + 30 + u16(buf, e.offset + 26) + u16(buf, e.offset + 28)
    const raw = buf.subarray(start, start + e.size)
    if (e.method === 0) return dec.decode(raw)
    if (e.method === 8) return dec.decode(await inflateRaw(raw))
    throw new Error('طريقة ضغط غير مدعومة.')
  }
}

const unescapeXml = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_m, g: string) => {
    if (g[0] === '#') return String.fromCodePoint(g[1].toLowerCase() === 'x' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10))
    return ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" } as Record<string, string>)[g.toLowerCase()]
  })

/** Text of every <t> inside a chunk, skipping phonetic runs. */
function textOf(xml: string) {
  const clean = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '')
  return [...clean.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1])).join('')
}

const colIndex = (ref: string) => {
  let n = 0
  for (const ch of ref.replace(/[0-9]/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

const num = (v: string) => {
  const n = Number(v)
  return Number.isFinite(n) ? String(parseFloat(n.toPrecision(12))) : v
}

export function parseSheetXml(xml: string, shared: string[]): string[][] {
  const rows: string[][] = []
  for (const r of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = []
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1], body = c[2] ?? ''
      const ref = /\br="([A-Z]+)[0-9]+"/.exec(attrs)?.[1]
      const type = /\bt="([^"]+)"/.exec(attrs)?.[1]
      const idx = ref ? colIndex(ref) : cells.length
      if (idx > 200) continue
      const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
      let val = ''
      if (type === 'inlineStr') val = textOf(body)
      else if (v !== undefined) val = type === 's' ? (shared[Number(v)] ?? '') : type === 'str' || type === 'e' ? unescapeXml(v) : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : num(v)
      while (cells.length < idx) cells.push('')
      cells[idx] = val.trim()
    }
    if (cells.some((x) => x !== '')) rows.push(cells)
  }
  return rows
}

export async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const read = openZip(new Uint8Array(buf))
  const wb = await read('xl/workbook.xml')
  if (!wb) throw new Error('الملف ليس ملف Excel صالح.')
  const rid = /<sheet\b[^>]*\br:id="([^"]+)"/.exec(wb)?.[1]
  const rels = (await read('xl/_rels/workbook.xml.rels')) ?? ''
  let target = ''
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    if (new RegExp(`\\bId="${rid}"`).test(m[0])) target = /\bTarget="([^"]+)"/.exec(m[0])?.[1] ?? ''
  }
  const path = target ? (target.startsWith('/') ? target.slice(1) : `xl/${target}`) : 'xl/worksheets/sheet1.xml'
  const sheet = await read(path)
  if (!sheet) throw new Error('مش لاقي الورقة الأولى في الملف.')
  const sst = (await read('xl/sharedStrings.xml')) ?? ''
  const shared = [...sst.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map((m) => textOf(m[1] ?? ''))
  return parseSheetXml(sheet, shared)
}
