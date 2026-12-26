import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { aiMapColumns } from '../lib/assistant'
import { autoMapHeaders, buildRows, FIELD_INFO, FIELD_KEYS, fillSkus } from '../lib/aiTasks'
import { ERROR_AR, parseCsv } from '../lib/catalog'
import { useProducts } from '../lib/data'
import { readXlsx } from '../lib/xlsx'
import { downloadCsv } from '../lib/repairs'
import { Button, ErrorText, inputCls, Modal } from './ui'

type Result = { applied: boolean; rows: number; created?: number; updated?: number; errors: { row: number; error: string }[] }
const MAX_ROWS = 2000
const MAX_BARCODES = 300

/**
 * Smart product import for owner/manager. The AI only suggests which column is which field; SKUs are generated here
 * (unique against the file and the database); the database function validates every row and writes nothing until the
 * file is clean and the person confirms. Writes go through the person's own login, never through the AI.
 */
export default function AiImport({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const products = useProducts()
  const [table, setTable] = useState<string[][]>([])
  const [mapping, setMapping] = useState<(string | null)[]>([])
  const [fileName, setFileName] = useState('')
  const [aiNote, setAiNote] = useState('')
  const [barcodes, setBarcodes] = useState(false)
  const [res, setRes] = useState<Result | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState<unknown>(null)

  const headers = table[0] ?? []
  const missingRequired = FIELD_KEYS.filter((k) => FIELD_INFO[k].required && !mapping.includes(k))
  // Rows exactly as they will be sent (with generated SKUs), recomputed whenever the mapping changes.
  const prepared = useMemo(() => {
    if (table.length < 2) return { rows: [] as Record<string, string>[], generated: 0 }
    const rows = buildRows(table, mapping)
    const existing = (products.data ?? []).flatMap((p) => p.variants.map((v) => v.sku))
    const generated = fillSkus(rows, existing)
    return { rows, generated }
  }, [table, mapping, products.data])
  const generatedSet = useMemo(() => {
    const raw = buildRows(table, mapping)
    return new Set(raw.map((r, i) => (r.sku ? -1 : i)).filter((i) => i >= 0))
  }, [table, mapping])

  function reset() { setTable([]); setMapping([]); setFileName(''); setAiNote(''); setRes(null); setErr(null); setBusy(''); setBarcodes(false) }
  function close() { reset(); onClose() }

  async function pick(file: File | undefined) {
    reset()
    if (!file) return
    try {
      if (file.size > 2_000_000) throw new Error('الملف أكبر من 2 ميجا.')
      if (/\.xls$/i.test(file.name)) throw new Error('ملف xls القديم مش مدعوم. احفظه كـ xlsx أو CSV وارفعه تاني.')
      const buf = await file.arrayBuffer()
      const isZip = new Uint8Array(buf.slice(0, 2)).join() === '80,75'
      const t = isZip ? await readXlsx(buf) : parseCsv(new TextDecoder().decode(buf))
      if (t.length < 2) throw new Error('الملف فاضي أو من غير صفوف. أول صف لازم يكون عناوين الأعمدة.')
      if (t.length - 1 > MAX_ROWS) throw new Error(`الحد الأقصى ${MAX_ROWS} صف في المرة.`)
      const width = Math.max(...t.map((r) => r.length))
      const head = Array.from({ length: width }, (_, i) => t[0][i] ?? '')
      setTable([head, ...t.slice(1)]); setFileName(file.name)
      const local = autoMapHeaders(head)
      setMapping(local)
      // Anything the local rules could not place goes to the AI (headers + 3 sample rows only).
      if (head.some((h, i) => h && !local[i])) {
        setBusy('ai')
        try {
          const ai = await aiMapColumns(head, t.slice(1, 4))
          const used = new Set(local.filter(Boolean))
          setMapping(local.map((k, i) => k ?? (ai[i] && !used.has(ai[i]) ? (used.add(ai[i]), ai[i]) : null)))
          setAiNote('الذكاء الاصطناعي ساعد في مطابقة الأعمدة. راجعها قبل الفحص.')
        } catch { setAiNote('رتّبت الأعمدة اللي اتعرفت تلقائيًا. الباقي اختاره بإيدك.') }
        setBusy('')
      }
    } catch (e) { setErr(e) }
  }

  async function check() {
    setBusy('check'); setErr(null); setRes(null)
    const { data, error } = await supabase.rpc('import_catalog', { p_rows: prepared.rows, p_apply: false })
    setBusy('')
    if (error) return setErr(error)
    setRes(data as Result)
  }

  async function apply() {
    setBusy('apply'); setErr(null)
    try {
      const rows = prepared.rows.map((r) => ({ ...r }))
      if (barcodes) {
        const need = rows.filter((r) => !r.barcode)
        if (need.length > MAX_BARCODES) throw new Error(`توليد الباركود لحد ${MAX_BARCODES} صنف في المرة. شيل الاختيار أو قسّم الملف.`)
        for (const r of need) {
          const { data, error } = await supabase.rpc('next_barcode')
          if (error) throw error
          r.barcode = String(data)
        }
      }
      const { data, error } = await supabase.rpc('import_catalog', { p_rows: rows, p_apply: true })
      if (error) throw error
      setRes(data as Result)
      if ((data as Result).applied) ['products', 'costs', 'categories', 'stock'].forEach((k) => void qc.invalidateQueries({ queryKey: [k] }))
    } catch (e) { setErr(e) }
    setBusy('')
  }

  const errs = res?.errors ?? []
  const ready = res && !res.applied && errs.length === 0
  return (
    <Modal open={open} onClose={close} title="استيراد ذكي للمنتجات (Excel / CSV)" wide
      footer={<>
        <Button onClick={close}>{res?.applied ? 'تم' : 'إلغاء'}</Button>
        {!res?.applied && !ready && <Button variant="primary" disabled={!!busy || table.length < 2 || missingRequired.length > 0} onClick={() => void check()}>{busy === 'check' ? 'جارٍ الفحص…' : 'فحص الملف'}</Button>}
        {ready && <Button variant="primary" disabled={!!busy} onClick={() => void apply()}>{busy === 'apply' ? 'جارٍ الاستيراد…' : `استيراد ${res.rows} صف`}</Button>}
      </>}>
      <div className="space-y-4 text-sm">
        <div className="rounded-xl border border-line bg-fill-2 p-3">
          <p className="mb-1 font-semibold">الحقول المطلوبة في الملف</p>
          <p><b>لازم:</b> {FIELD_KEYS.filter((k) => FIELD_INFO[k].required).map((k) => FIELD_INFO[k].ar).join('، ')}.</p>
          <p className="text-muted"><b>اختياري:</b> {FIELD_KEYS.filter((k) => !FIELD_INFO[k].required).map((k) => FIELD_INFO[k].ar).join('، ')}.</p>
          <p className="mt-1 text-muted">أول صف عناوين الأعمدة، بأي أسماء (عربي أو إنجليزي) والمساعد بيطابقها. الـ SKU لو فاضي بيتولّد تلقائيًا وفريد. الأصناف الموجودة بنفس الـ SKU بيتحدّث سعرها.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-label="ملف المنتجات" onChange={(e) => void pick(e.target.files?.[0])} className="max-w-full text-sm" />
          <Button small onClick={() => downloadCsv('products-template.csv', ['اسم المنتج', 'القسم', 'العلامة', 'اللون', 'السعة', 'الحالة', 'سعر البيع', 'التكلفة'], [['iPhone 15 Pro', 'موبايلات', 'Apple', 'تيتانيوم', '256GB', 'جديد', '55000', '50000']])}>ملف نموذجي</Button>
        </div>
        <ErrorText error={err} />
        {busy === 'ai' && <p className="text-muted">المساعد بيطابق الأعمدة…</p>}

        {table.length > 1 && (
          <>
            <div>
              <p className="mb-2 font-semibold">{fileName}: {table.length - 1} صف. كل عمود يقابل أي حقل؟</p>
              {aiNote && <p className="mb-2 text-muted">✦ {aiNote}</p>}
              <div className="max-h-64 overflow-auto rounded-xl border border-line">
                <table className="w-full text-xs">
                  <tbody>
                    {headers.map((h, i) => (
                      <tr key={i} className="border-b border-line/60 last:border-0">
                        <td className="whitespace-nowrap p-2 font-semibold" dir="auto">{h || `(عمود ${i + 1})`}</td>
                        <td className="p-2 text-muted" dir="auto">{table.slice(1, 3).map((r) => r[i]).filter(Boolean).join(' • ')}</td>
                        <td className="p-2">
                          <select className={inputCls} aria-label={`حقل العمود ${h}`} value={mapping[i] ?? ''}
                            onChange={(e) => { const v = e.target.value || null; setRes(null); setMapping(mapping.map((k, j) => (j === i ? v : k === v ? null : k))) }}>
                            <option value="">— تجاهل —</option>
                            {FIELD_KEYS.map((k) => <option key={k} value={k}>{FIELD_INFO[k].ar}{FIELD_INFO[k].required ? ' *' : ''}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {missingRequired.length > 0 && <p role="alert" className="mt-2 text-danger">لسه مفيش عمود لـ: {missingRequired.map((k) => FIELD_INFO[k].ar).join('، ')}.</p>}
            </div>
            {prepared.generated > 0 && (
              <p className="text-muted">✦ اتولّد {prepared.generated} SKU فريد للأصناف اللي من غير كود (مثال: {prepared.rows[[...generatedSet][0] ?? 0]?.sku}).</p>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={barcodes} onChange={(e) => setBarcodes(e.target.checked)} />
              ولّد باركود داخلي فريد للأصناف اللي من غير باركود (لحد {MAX_BARCODES})
            </label>
          </>
        )}

        {ready && <p role="status" className="rounded-xl border border-ok/30 bg-ok/10 px-3 py-2 text-ok">الملف سليم: {res.rows} صف جاهز. راجع واضغط «استيراد».</p>}
        {res?.applied && <p role="status" className="rounded-xl border border-ok/30 bg-ok/10 px-3 py-2 text-ok">تم الاستيراد: {res.created} صنف جديد و {res.updated} صنف اتحدّث.</p>}
        {errs.length > 0 && (
          <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-danger">
            <p className="mb-1 font-semibold">{errs.length} صف فيه خطأ. صحّح الملف أو الأعمدة وارفعه تاني:</p>
            <ul className="max-h-52 list-disc space-y-0.5 overflow-y-auto ps-5">
              {errs.slice(0, 100).map((e, i) => <li key={i}>{prepared.rows[e.row - 1]?.name || `صف ${e.row}`}: {ERROR_AR[e.error] ?? e.error}</li>)}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  )
}
