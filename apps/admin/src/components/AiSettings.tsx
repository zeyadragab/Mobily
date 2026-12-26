import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getAiConfig, setAiConfig } from '../lib/assistant'
import { ROLE_LABEL, type AppRole } from '../lib/roles'
import { State } from './State'
import { Button, Card, ErrorText, Field, inputCls } from './ui'

const ROLES = Object.keys(ROLE_LABEL) as AppRole[]
const timeAr = (iso: string) => new Date(iso).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'short' })

/** Owner only: who sees the assistant, who may use its AI part, and how many AI answers each person gets per 24h. */
export default function AiSettings() {
  const qc = useQueryClient()
  const cfg = useQuery({ queryKey: ['ai-config'], queryFn: getAiConfig })
  const [seen, setSeen] = useState<string[]>([])
  const [ai, setAi] = useState<string[]>([])
  const [limit, setLimit] = useState('20')
  const [ready, setReady] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (cfg.data && !ready) {
      setSeen(cfg.data.assistant_roles); setAi(cfg.data.ai_roles); setLimit(String(cfg.data.daily_limit)); setReady(true)
    }
  }, [cfg.data, ready])

  const save = useMutation({
    mutationFn: async () => {
      const n = Math.floor(Number(limit))
      if (!Number.isFinite(n) || n < 1 || n > 500) throw new Error('الحد اليومي من 1 إلى 500.')
      await setAiConfig({ assistant_roles: seen, ai_roles: ai, daily_limit: n })
    },
    onSuccess: () => {
      setSaved(true)
      void qc.invalidateQueries({ queryKey: ['ai-config'] })
      void qc.invalidateQueries({ queryKey: ['ai-access'] })
    },
  })

  if (cfg.isLoading || !ready) return cfg.isError
    ? <State kind="error" text="تعذّر تحميل إعدادات المساعد. تأكد من تطبيق آخر تحديث لقاعدة البيانات." action={<Button onClick={() => void cfg.refetch()}>حاول تاني</Button>} />
    : <State kind="loading" />

  const toggle = (list: string[], set: (v: string[]) => void, r: string) => {
    setSaved(false)
    set(list.includes(r) ? list.filter((x) => x !== r) : [...list, r])
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h3 className="mb-1 font-bold">مين يشوف المساعد ويستخدم الذكاء الاصطناعي</h3>
        <p className="mb-3 text-xs text-muted">
          «يظهر» يعني زر المساعد ظاهر للدور ده (بيجاوب من شرح النظام ببلاش). «ذكاء اصطناعي» يعني يقدر كمان يسأل Gemini لما الشرح ميكفيش، ويستخدم استيراد المنتجات الذكي والفلاتر. المالك دايمًا عنده الاتنين.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-start text-xs text-muted"><th className="py-1 text-start">الدور</th><th>يظهر</th><th>ذكاء اصطناعي</th></tr></thead>
            <tbody>
              {ROLES.map((r) => {
                const isOwner = r === 'owner'
                return (
                  <tr key={r} className="border-t border-line/60">
                    <td className="py-2">{ROLE_LABEL[r]}</td>
                    <td className="text-center">
                      <input type="checkbox" aria-label={`${ROLE_LABEL[r]}: يظهر`} disabled={isOwner} checked={isOwner || seen.includes(r)}
                        onChange={() => toggle(seen, setSeen, r)} />
                    </td>
                    <td className="text-center">
                      <input type="checkbox" aria-label={`${ROLE_LABEL[r]}: ذكاء اصطناعي`} disabled={isOwner || (!seen.includes(r))} checked={isOwner || (ai.includes(r) && seen.includes(r))}
                        onChange={() => toggle(ai, setAi, r)} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="grid gap-3 p-5 sm:grid-cols-2">
        <Field label="الحد اليومي لكل شخص (ردود بالذكاء الاصطناعي)">
          <input className={inputCls} dir="ltr" inputMode="numeric" value={limit} onChange={(e) => { setSaved(false); setLimit(e.target.value.replace(/[^0-9]/g, '').slice(0, 3)) }} />
        </Field>
        <p className="self-end pb-2 text-xs text-muted">
          العدّاد بيبدأ من أول رد بالذكاء الاصطناعي للشخص ويتصفّر بعد 24 ساعة بالظبط. الشرح من النظام مش بيتحسب. لو الخطة المجانية من Google فيها حد أقل من ده، الحد الأقل هو اللي هيمشي.
        </p>
      </Card>

      <div className="flex items-center gap-3">
        <Button variant="primary" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'جارٍ الحفظ…' : 'حفظ'}</Button>
        {saved && <span role="status" className="text-sm text-ok">تم الحفظ</span>}
      </div>
      <ErrorText error={save.error} />

      <Card className="p-5">
        <h3 className="mb-2 font-bold">الاستخدام في آخر 24 ساعة</h3>
        {cfg.data && cfg.data.usage.length > 0 ? (
          <ul className="divide-y divide-line/60 text-sm">
            {cfg.data.usage.map((u, i) => (
              <li key={i} className="flex items-center justify-between py-2">
                <span>{u.name || 'بدون اسم'}</span>
                <span className="text-muted">{u.used} / {cfg.data!.daily_limit} · يتصفّر {timeAr(u.resets_at)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted">محدش استخدم الذكاء الاصطناعي لسه.</p>}
      </Card>
    </div>
  )
}
