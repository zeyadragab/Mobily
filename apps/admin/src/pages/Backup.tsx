import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { formatCairo } from '../lib/time'
import { Button, Card, Chip, ErrorText, Field, inputCls, PageHeader } from '../components/ui'
import { State } from '../components/State'

type Status = {
  db_bytes: number
  files_bytes: number
  limit_mb: number
  limit_is_default: boolean
  last_backup_epoch: number | null
  top_tables: { name: string; bytes: number; rows: number }[]
}
type Manifest = {
  format: string
  version: number
  exported_at: string
  tables: { name: string; rows: number }[]
  sequences: Record<string, number | null>
}
type BackupFile = Manifest & { data: Record<string, unknown[]> }

const MB = 1024 * 1024
const CHUNK = 1000

function fmtBytes(b: number) {
  if (b >= 1024 * MB) return `${(b / (1024 * MB)).toFixed(2)} GB`
  if (b >= MB) return `${(b / MB).toFixed(1)} MB`
  return `${Math.max(1, Math.round(b / 1024))} KB`
}

function advice(s: Status) {
  const pct = (s.db_bytes / (s.limit_mb * MB)) * 100
  const out: { tone: 'danger' | 'warn' | 'ok' | 'info'; text: string }[] = []
  if (pct >= 90) out.push({ tone: 'danger', text: 'المساحة أوشكت على الامتلاء. ترقّى لباقة أكبر في Supabase فوراً أو انقل البيانات القديمة، وخد نسخة احتياطية الآن.' })
  else if (pct >= 70) out.push({ tone: 'warn', text: 'المساحة تعدّت 70%. خطّط لترقية الباقة قريباً وخد نسخة احتياطية.' })
  else out.push({ tone: 'ok', text: 'المساحة كويسة، مفيش حاجة مطلوبة دلوقتي.' })
  const audit = s.top_tables.find((t) => t.name === 'audit_log')
  if (audit && s.db_bytes > 50 * MB && audit.bytes / s.db_bytes > 0.4)
    out.push({ tone: 'warn', text: 'سجل العمليات واخد أكتر من 40% من المساحة. فكّر في أرشفة السجلات القديمة بعد ما تاخد نسخة.' })
  if (s.files_bytes > 0.5 * s.limit_mb * MB * 0.5)
    out.push({ tone: 'warn', text: 'الصور والملفات كبيرة. صغّر الصور قبل رفعها أو امسح الصور غير المستخدمة.' })
  const days = s.last_backup_epoch ? (Date.now() / 1000 - s.last_backup_epoch) / 86400 : null
  if (days === null) out.push({ tone: 'warn', text: 'ما اتاخدتش نسخة احتياطية قبل كده. اضغط «تنزيل نسخة كاملة» وخزّنها في مكان آمن.' })
  else if (days > 7) out.push({ tone: 'warn', text: `آخر نسخة احتياطية كانت من ${Math.floor(days)} يوم. خد نسخة جديدة (يُفضّل مرة في الأسبوع).` })
  if (s.limit_is_default)
    out.push({ tone: 'info', text: 'حد المساحة الحالي افتراضي (500 ميجا، باقة Supabase المجانية). عدّله من الأسفل حسب باقتك الفعلية.' })
  return { pct, out }
}

export default function Backup() {
  const qc = useQueryClient()
  const status = useQuery({
    queryKey: ['storage-status'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_storage_status')
      if (error) throw error
      return data as Status
    },
  })

  const [limit, setLimit] = useState('')
  const saveLimit = useMutation({
    mutationFn: async () => {
      const v = Number(limit)
      if (!Number.isFinite(v) || v < 10) throw new Error('اكتب حد المساحة بالميجا (10 أو أكتر)')
      const { error } = await supabase.from('app_settings').upsert({ key: 'db_limit_mb', value: v }, { onConflict: 'key' })
      if (error) throw error
    },
    onSuccess: () => {
      setLimit('')
      qc.invalidateQueries({ queryKey: ['storage-status'] })
    },
  })

  // ----- export -----
  const [progress, setProgress] = useState('')
  const exp = useMutation({
    mutationFn: async () => {
      setProgress('تجهيز القائمة…')
      const { data: m, error: me } = await supabase.rpc('backup_manifest')
      if (me) throw me
      const manifest = m as Manifest
      const data: Record<string, unknown[]> = {}
      let done = 0
      const total = manifest.tables.reduce((a, t) => a + t.rows, 0)
      for (const t of manifest.tables) {
        const rows: unknown[] = []
        for (let off = 0; off < t.rows; off += CHUNK) {
          const { data: part, error } = await supabase.rpc('backup_chunk', { p_table: t.name, p_offset: off, p_limit: CHUNK })
          if (error) throw error
          rows.push(...(part as unknown[]))
          done += (part as unknown[]).length
          setProgress(`جارٍ التنزيل… ${done} / ${total} سجل (${t.name})`)
        }
        data[t.name] = rows
      }
      const file: BackupFile = { ...manifest, data }
      const blob = new Blob([JSON.stringify(file)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `phonestore-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(a.href)
      await supabase.rpc('backup_mark_done')
      setProgress(`تم تنزيل النسخة (${fmtBytes(blob.size)}، ${total} سجل).`)
      qc.invalidateQueries({ queryKey: ['storage-status'] })
    },
    onError: () => setProgress(''),
  })

  // ----- import -----
  const fileRef = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<BackupFile | null>(null)
  const [fileErr, setFileErr] = useState('')
  const [confirm, setConfirm] = useState('')
  const [restored, setRestored] = useState<Record<string, number> | null>(null)

  async function onFile(f: File | undefined) {
    setPicked(null)
    setFileErr('')
    setRestored(null)
    if (!f) return
    try {
      const j = JSON.parse(await f.text()) as BackupFile
      if (j.format !== 'phonestore-backup' || j.version !== 1 || !j.data) throw new Error()
      setPicked(j)
    } catch {
      setFileErr('الملف ده مش نسخة احتياطية صحيحة من النظام.')
    }
  }
  const restore = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('restore_backup', { p: picked, p_confirm: confirm })
      if (error) throw error
      return (data as { restored: Record<string, number> }).restored
    },
    onSuccess: (r) => {
      setRestored(r)
      setPicked(null)
      setConfirm('')
      if (fileRef.current) fileRef.current.value = ''
      qc.invalidateQueries()
    },
  })

  if (status.isLoading) return <State kind="loading" />
  if (status.error || !status.data) return <State kind="error" title="تعذّر قراءة حالة المساحة" text="تأكد إن الترحيل 0046 اتطبّق على قاعدة البيانات." />
  const s = status.data
  const { pct, out } = advice(s)
  const tone = pct >= 90 ? 'danger' : pct >= 70 ? 'warn' : 'ok'
  const barColor = tone === 'danger' ? 'bg-danger' : tone === 'warn' ? 'bg-warn' : 'bg-accent'

  return (
    <div>
      <PageHeader title="التخزين والنسخ الاحتياطي" subtitle="مساحة قاعدة البيانات، نسخة كاملة للتنزيل، واستعادتها وقت ما تحتاج." />

      <Card className="mb-5 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">مساحة قاعدة البيانات</h2>
          <Chip tone={tone}>{pct.toFixed(1)}%</Chip>
        </div>
        <p className="mt-2 text-2xl font-bold">
          {fmtBytes(s.db_bytes)} <span className="text-base font-normal text-muted">من {s.limit_mb} MB</span>
        </p>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-black/10">
          <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, Math.max(1, pct))}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted">الصور والملفات المرفوعة: {fmtBytes(s.files_bytes)} (بتتحسب منفصلة في Supabase Storage)</p>

        <ul className="mt-4 space-y-2">
          {out.map((a, i) => (
            <li key={i} className="flex items-start gap-2 text-sm">
              <Chip tone={a.tone}>{a.tone === 'ok' ? 'تمام' : a.tone === 'info' ? 'معلومة' : 'تنبيه'}</Chip>
              <span>{a.text}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <h3 className="mb-2 text-sm font-semibold">أكبر الجداول</h3>
            <table className="w-full text-sm">
              <tbody>
                {s.top_tables.map((t) => (
                  <tr key={t.name} className="border-t border-black/5">
                    <td className="py-1">{t.name}</td>
                    <td className="py-1 text-muted">{t.rows} سجل</td>
                    <td className="py-1 text-left">{fmtBytes(t.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <Field label="حد المساحة في باقتك (ميجا)">
              <input className={inputCls} inputMode="numeric" placeholder={String(s.limit_mb)} value={limit} onChange={(e) => setLimit(e.target.value)} />
            </Field>
            <div className="mt-2">
              <Button variant="primary" small disabled={!limit || saveLimit.isPending} onClick={() => saveLimit.mutate()}>حفظ الحد</Button>
            </div>
            <ErrorText error={saveLimit.error} />
          </div>
        </div>
      </Card>

      <Card className="mb-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">نسخة احتياطية كاملة</h2>
          <Chip tone={s.last_backup_epoch ? 'info' : 'warn'}>
            {s.last_backup_epoch ? `آخر نسخة: ${formatCairo(new Date(s.last_backup_epoch * 1000).toISOString())}` : 'لا توجد نسخة بعد'}
          </Chip>
        </div>
        <p className="mt-2 text-sm text-muted">
          بتنزّل ملف واحد فيه كل بيانات المتجر (مبيعات، مخزون، عملاء، صيانة، حسابات، إعدادات، سجل العمليات). مش بيشمل كلمات السر ولا الأرقام السرية (PIN).
          خزّن الملف في مكان آمن لأنه فيه بيانات حقيقية.
        </p>
        <div className="mt-3">
          <Button variant="primary" disabled={exp.isPending} onClick={() => exp.mutate()}>
            {exp.isPending ? 'جارٍ التنزيل…' : 'تنزيل نسخة كاملة'}
          </Button>
        </div>
        {progress && <p className="mt-2 text-sm">{progress}</p>}
        <ErrorText error={exp.error} />
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold">استعادة نسخة</h2>
        <p className="mt-2 text-sm text-muted">
          الاستعادة بتشتغل بس لو النظام فاضي من المبيعات والمنتجات والعملاء والصيانة والورديات (يعني بعد إعادة الضبط). المستخدمين وحساباتهم مش بتتغيّر.
          لو العملية فشلت في أي خطوة بيتم التراجع عن كل حاجة.
        </p>
        <input ref={fileRef} type="file" accept="application/json,.json" className="mt-3 block text-sm" onChange={(e) => onFile(e.target.files?.[0])} />
        {fileErr && <p className="mt-2 text-sm text-danger">{fileErr}</p>}
        {picked && (
          <div className="mt-3 rounded-xl bg-black/5 p-3 text-sm">
            <p>نسخة بتاريخ: <b>{formatCairo(picked.exported_at)}</b></p>
            <p className="mt-1 text-muted">
              {picked.tables.filter((t) => t.rows > 0).map((t) => `${t.name}: ${t.rows}`).join(' · ') || 'النسخة فاضية'}
            </p>
            <div className="mt-3 max-w-xs">
              <Field label="اكتب RESTORE للتأكيد">
                <input className={inputCls} dir="ltr" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
              </Field>
            </div>
            <div className="mt-3">
              <Button variant="danger" disabled={confirm !== 'RESTORE' || restore.isPending} onClick={() => restore.mutate()}>
                {restore.isPending ? 'جارٍ الاستعادة…' : 'استعادة هذه النسخة'}
              </Button>
            </div>
          </div>
        )}
        <ErrorText error={restore.error} />
        {restored && (
          <p className="mt-3 text-sm text-ok">
            تمت الاستعادة: {Object.values(restored).reduce((a, b) => a + b, 0)} سجل. حدّث الصفحة وافتح وردية جديدة.
          </p>
        )}
      </Card>
    </div>
  )
}
