import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { Button, Card, ErrorText, Field, inputCls } from '../components/ui'
import { supabase } from '../lib/supabase'
import { formatCairo } from '../lib/time'
import { State } from '../components/State'

type Row = {
  id: number
  occurred_at: string
  actor_id: string | null
  entity: string
  entity_id: string | null
  action: string
  reason: string | null
}

function PurgePanel({ entities, actions }: { entities: string[]; actions: string[] }) {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [entity, setEntity] = useState('')
  const [action, setAction] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState('')
  // dates are Cairo calendar days: [from 00:00, to+1 day 00:00)
  const iso = (d: string, plus = 0) => {
    if (!d) return null
    const x = new Date(d + 'T00:00:00+02:00')
    x.setDate(x.getDate() + plus)
    return x.toISOString()
  }
  const args = () => ({ p_from: iso(from), p_to: iso(to, 1), p_entity: entity || null, p_action: action || null })
  const hasFilter = Boolean(from || to || entity || action)

  const preview = useQuery({
    queryKey: ['audit-purge-preview', from, to, entity, action],
    enabled: open && hasFilter,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('audit_purge_preview', args())
      if (error) throw error
      return data as number
    },
  })
  const purge = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('audit_purge', { ...args(), p_confirm: confirm })
      if (error) throw error
      return data as number
    },
    onSuccess: (n) => {
      setMsg(`تم حذف ${n} سجل. تم تسجيل عملية الحذف نفسها في السجل ولا يمكن حذفها.`)
      setConfirm('')
      qc.invalidateQueries({ queryKey: ['audit'] })
      qc.invalidateQueries({ queryKey: ['audit-purge-preview'] })
    },
  })

  if (!open)
    return (
      <div>
        <Button small onClick={() => setOpen(true)}>حذف من السجل (المالك فقط)</Button>
        {msg && <p className="mt-2 text-sm text-ok">{msg}</p>}
      </div>
    )
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">حذف سجلات من سجل العمليات</h2>
        <Button small onClick={() => setOpen(false)}>إغلاق</Button>
      </div>
      <p className="mt-1 text-sm text-muted">
        اختار الفلتر اللي عايز تمسحه. الحذف نهائي، فنزّل CSV الأول. عملية الحذف نفسها بتتسجّل في السجل باسمك ومش ممكن تتمسح.
      </p>
      <div className="mt-3 grid gap-3 md:grid-cols-4">
        <Field label="من تاريخ"><input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="إلى تاريخ (شامل)"><input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <Field label="الكيان">
          <select className={inputCls} value={entity} onChange={(e) => setEntity(e.target.value)}>
            <option value="">الكل</option>
            {entities.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="الإجراء">
          <select className={inputCls} value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">الكل</option>
            {actions.filter((x) => x !== 'purge').map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </Field>
      </div>
      <p className="mt-3 text-sm">
        {!hasFilter ? 'اختار فلتر واحد على الأقل.' : preview.isLoading ? 'جارٍ العدّ…' : `هيتحذف: ${preview.data ?? 0} سجل`}
      </p>
      {hasFilter && (preview.data ?? 0) > 0 && (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-48">
            <Field label="اكتب DELETE للتأكيد"><input dir="ltr" className={inputCls} value={confirm} onChange={(e) => setConfirm(e.target.value)} /></Field>
          </div>
          <Button variant="danger" disabled={confirm !== 'DELETE' || purge.isPending} onClick={() => purge.mutate()}>
            {purge.isPending ? 'جارٍ الحذف…' : 'حذف نهائي'}
          </Button>
        </div>
      )}
      <ErrorText error={purge.error} />
      {msg && <p className="mt-2 text-sm text-ok">{msg}</p>}
    </Card>
  )
}

export default function AuditLog() {
  const { hasRole } = useAuth()
  const isOwner = hasRole('owner')
  const [search, setSearch] = useState('')
  const [dir, setDir] = useState<'desc' | 'asc'>('desc')

  const q = useQuery({
    queryKey: ['audit'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('audit_log')
        .select('id,occurred_at,actor_id,entity,entity_id,action,reason')
        .order('occurred_at', { ascending: false })
        .limit(500)
      if (error) throw error
      return data as Row[]
    },
  })

  const rows = useMemo(() => {
    const s = search.trim().toLowerCase()
    const f = (q.data ?? []).filter(
      (r) =>
        !s ||
        [r.entity, r.entity_id, r.action, r.actor_id, r.reason]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(s)),
    )
    return dir === 'desc' ? f : [...f].reverse()
  }, [q.data, search, dir])

  function exportCsv() {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const head = ['id', 'occurred_at', 'actor_id', 'entity', 'entity_id', 'action', 'reason']
    const lines = rows.map((r) =>
      [r.id, r.occurred_at, r.actor_id, r.entity, r.entity_id, r.action, r.reason].map(esc).join(','),
    )
    const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8',
    })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'audit-log.csv'
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">سجل العمليات</h1>
      {isOwner && (
        <PurgePanel
          entities={[...new Set((q.data ?? []).map((r) => r.entity))].sort()}
          actions={[...new Set((q.data ?? []).map((r) => r.action))].sort()}
        />
      )}
      <div className="flex flex-wrap gap-2">
        <input
          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm"
          placeholder="بحث بالكيان أو المرجع أو الإجراء"
          aria-label="بحث"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          className="rounded-lg border border-line px-3 py-2 text-sm"
          onClick={() => setDir(dir === 'desc' ? 'asc' : 'desc')}
        >
          الوقت {dir === 'desc' ? '↓' : '↑'}
        </button>
        <button
          className="rounded-lg border border-line px-3 py-2 text-sm disabled:opacity-50"
          disabled={rows.length === 0}
          onClick={exportCsv}
        >
          تصدير CSV
        </button>
      </div>

      {q.isLoading && <State kind="loading" />}
      {q.isError && <State kind="error" text="تعذّر تحميل السجل." />}
      {q.data && rows.length === 0 && <State kind="empty" title="لا توجد أحداث مطابقة" />}

      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="text-muted">
              <tr className="border-b border-line text-start">
                {['الوقت', 'الكيان', 'المرجع', 'الإجراء', 'المستخدم'].map((h) => (
                  <th key={h} scope="col" className="p-3 text-start font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0">
                  <td className="whitespace-nowrap p-3">{formatCairo(r.occurred_at)}</td>
                  <td className="p-3">{r.entity}</td>
                  <td className="p-3 font-mono text-xs" dir="ltr">
                    {r.entity_id?.slice(0, 8)}
                  </td>
                  <td className="p-3">{r.action}</td>
                  <td className="p-3 font-mono text-xs" dir="ltr">
                    {r.actor_id?.slice(0, 8) ?? 'system'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
