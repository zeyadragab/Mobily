import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { fromMinor, toMinor } from '../lib/money'
import type { RepairPartRequest } from '../lib/repairs'
import { supabase } from '../lib/supabase'
import { formatEGP } from '../lib/money'
import { Button, Chip, ErrorText, Field, inputCls } from './ui'

/** Who we buy the part from, what one piece costs us, and whether we already paid. The owner sees this
 *  on the request and needs the vendor and price filled in before approving. */
export default function PartPurchaseForm({ request, onSaved }: { request: RepairPartRequest; onSaved?: () => void }) {
  const client = useQueryClient()
  const [vendor, setVendor] = useState(request.vendor_name ?? '')
  const [cost, setCost] = useState(request.unit_cost != null ? fromMinor(toMinor(request.unit_cost)) : '')
  const [paid, setPaid] = useState(request.is_paid)
  const save = useMutation({
    mutationFn: async () => {
      let unit: string | null = null
      if (cost.trim()) {
        try { unit = fromMinor(toMinor(cost)) } catch { throw new Error('اكتب سعر القطعة بشكل صحيح (أرقام فقط).') }
        if (toMinor(unit) < 0) throw new Error('اكتب سعر القطعة بشكل صحيح (أرقام فقط).')
      }
      const { error } = await supabase.rpc('set_repair_part_purchase', {
        p_request: request.id, p_vendor: vendor.trim(), p_unit_cost: unit, p_paid: paid,
      })
      if (error) throw error
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['maintenance'] }),
        client.invalidateQueries({ queryKey: ['repair-order-requests'] }),
        client.invalidateQueries({ queryKey: ['repair'] }),
      ])
      onSaved?.()
    },
  })
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate()
  }
  return (
    <form onSubmit={submit} className="grid gap-2 rounded-lg border border-line bg-bg p-3 sm:grid-cols-3">
      <Field label="اسم المورد"><input className={inputCls} maxLength={120} value={vendor} onChange={(event) => setVendor(event.target.value)} /></Field>
      <Field label="سعر القطعة علينا (جنيه)"><input className={inputCls} inputMode="decimal" dir="ltr" value={cost} onChange={(event) => setCost(event.target.value)} /></Field>
      <label className="flex items-center gap-2 pb-2 text-sm sm:self-end">
        <input type="checkbox" checked={paid} onChange={(event) => setPaid(event.target.checked)} /> اتدفعت للمورد
      </label>
      <div className="flex items-center gap-2 sm:col-span-3">
        <Button small variant="primary" disabled={save.isPending}>{save.isPending ? 'جارٍ الحفظ…' : 'حفظ بيانات الشراء'}</Button>
        <ErrorText error={save.error} />
      </div>
    </form>
  )
}

/** One line for read-only views: vendor, price per piece, paid or not. */
export function PartPurchaseSummary({ request }: { request: RepairPartRequest }) {
  if (!request.vendor_name && request.unit_cost == null) return <Chip tone="warn">بيانات الشراء ناقصة</Chip>
  return <span className="flex flex-wrap items-center gap-2 text-sm">
    <span dir="auto">المورد: {request.vendor_name || '—'}</span>
    <span>السعر: {request.unit_cost != null ? formatEGP(toMinor(request.unit_cost)) : '—'}</span>
    <Chip tone={request.is_paid ? 'ok' : 'warn'}>{request.is_paid ? 'مدفوعة' : 'لم تُدفع'}</Chip>
  </span>
}
