import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { State } from '../components/State'
import { Button, Card, Chip, ErrorText, Field, Modal, PageHeader, inputCls } from '../components/ui'
import { displayLogin } from '../lib/staff'
import { usePagePermissions, useTeam } from '../lib/people'
import { NAV, ROLE_LABEL, type AppRole } from '../lib/roles'
import { supabase } from '../lib/supabase'

/** Staff list and, for the owner, which pages each person may open. Roles decide what the database allows; a switched-off page hides the page and its data on top of that. */
export default function Team() {
  const qc = useQueryClient()
  const { hasRole, session } = useAuth()
  const owner = hasRole('owner')
  const team = useTeam()
  const perms = usePagePermissions()
  const [picked, setPicked] = useState<string | null>(null)

  const toggle = useMutation({
    mutationFn: async (v: { user: string; page: string; allowed: boolean | null }) => {
      const { error } = await supabase.rpc('set_page_permission', { p_user: v.user, p_page: v.page, p_allowed: v.allowed })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['page-permissions'] }),
  })

  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ username: '', password: '', full_name: '', job_title: '', role: 'cashier' })
  const [notice, setNotice] = useState<string | null>(null)
  // live checks, same rules as the manage-staff function
  const uname = form.username
  const unameError = uname === '' ? null
    : uname.includes('@') ? 'اسم المستخدم مينفعش فيه @ (استخدم حروف وأرقام بس).'
    : /[A-Z]/.test(uname) ? 'حروف إنجليزي صغيرة بس (small).'
    : /\s/.test(uname) ? 'مينفعش مسافات.'
    : !/^[a-z0-9]/.test(uname) ? 'لازم يبدأ بحرف إنجليزي أو رقم.'
    : !/^[a-z0-9._-]+$/.test(uname) ? 'مسموح بس: حروف إنجليزي وأرقام و . _ -'
    : uname.length < 3 ? 'لازم 3 أحرف على الأقل.'
    : uname.length > 30 ? 'الحد الأقصى 30 حرف.'
    : null
  const passError = form.password !== '' && form.password.length < 8 ? 'كلمة المرور 8 أحرف على الأقل.' : null
  const formInvalid = unameError !== null || passError !== null || uname === '' || form.password === ''
  const call =async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('manage-staff', { body })
    // a non-2xx reply carries our Arabic message in its body
    if (error) {
      const res = (error as { context?: Response }).context
      const msg = res ? ((await res.json().catch(() => null)) as { error?: string } | null)?.error : null
      throw new Error(msg || 'خدمة إدارة المستخدمين مش شغالة (الدالة manage-staff لم تُنشر على Supabase).')
    }
    return data as { ok: boolean; mode?: string }
  }
  const add = useMutation({
    mutationFn: () => call({ action: 'create', ...form }),
    onSuccess: () => {
      setAdding(false); setForm({ username: '', password: '', full_name: '', job_title: '', role: 'cashier' })
      setNotice('تم إضافة المستخدم. اديله اسم المستخدم وكلمة المرور.')
      void qc.invalidateQueries({ queryKey: ['team'] })
    },
  })
  const remove = useMutation({
    mutationFn: (id: string) => call({ action: 'remove', user_id: id }),
    onSuccess: (r) => {
      setPicked(null)
      setNotice(r.mode === 'deactivated' ? 'عليه سجل عمليات فاتقفل حسابه (موقوف) بدل الحذف.' : 'تم حذف المستخدم.')
      void qc.invalidateQueries({ queryKey: ['team'] })
    },
  })

  const rows = team.data ?? []
  const member = rows.find((t) => t.id === picked) ?? null
  const denied = (user: string) => new Set((perms.data ?? []).filter((p) => p.user_id === user && !p.allowed).map((p) => p.page))
  const pagesFor = (roles: string[]) => NAV.filter((n) => n.to !== '/' && !n.soon && n.roles.some((r) => roles.includes(r)))
  const isOwnerRow = (roles: string[]) => roles.includes('owner')

  return (
    <div>
      <PageHeader title="إدارة الفريق" subtitle="مين شغال معانا وأدواره. المالك يقدر يقفل صفحات معينة على أي شخص (غير المالك)." />
      {owner && <div className="mb-3 flex justify-end"><Button variant="primary" onClick={() => { add.reset(); setAdding(true) }}>إضافة مستخدم</Button></div>}
      {notice && <p role="status" className="mb-3 rounded-[12px] border border-line px-3 py-2 text-sm">{notice}</p>}
      <ErrorText error={toggle.error} />
      <ErrorText error={remove.error} />
      {team.isLoading && <State kind="loading" />}
      {team.isError && <State kind="error" text="تعذّر تحميل الفريق." action={<Button onClick={() => void team.refetch()}>حاول تاني</Button>} />}
      {team.isSuccess && rows.length === 0 && <State kind="empty" title="لا يوجد مستخدمون" />}
      {rows.length > 0 && <Card className="mb-4 overflow-x-auto"><table className="w-full min-w-[620px] text-sm">
        <thead><tr className="border-b border-line text-muted">
          {['الاسم', 'الوظيفة', 'الأدوار', 'صفحات مقفولة', ''].map((h, i) => <th key={i} scope="col" className="p-3 text-start font-medium">{h}</th>)}
        </tr></thead>
        <tbody>{rows.map((t) => {
          const d = denied(t.id).size
          return <tr key={t.id} className="border-b border-line last:border-0">
            <td className="p-3"><p dir="auto" className="font-medium">{t.full_name || t.email || 'بدون اسم'}{!t.is_active && <span className="ms-2"><Chip>موقوف</Chip></span>}</p>{t.email && <bdi className="text-xs text-muted">{displayLogin(t.email)}</bdi>}</td>
            <td className="p-3" dir="auto">{t.job_title ?? '—'}</td>
            <td className="p-3"><div className="flex flex-wrap gap-1">{t.roles.length ? t.roles.map((r) => <Chip key={r} tone={r === 'owner' ? 'info' : 'neutral'}>{ROLE_LABEL[r as AppRole] ?? r}</Chip>) : <Chip tone="warn">بدون دور</Chip>}</div></td>
            <td className="p-3">{d ? <Chip tone="warn">{d}</Chip> : '—'}</td>
            <td className="p-3">{owner && t.id !== session?.user.id && <div className="flex gap-2">
              {!isOwnerRow(t.roles) && <Button small onClick={() => setPicked(picked === t.id ? null : t.id)}>الصفحات</Button>}
              <Button small variant="danger" disabled={remove.isPending} onClick={() => { setNotice(null); if (confirm(`حذف ${t.full_name || displayLogin(t.email) || 'المستخدم'}؟ مش هيقدر يدخل تاني.${isOwnerRow(t.roles) ? ' (ده حساب مالك)' : ''}`)) remove.mutate(t.id) }}>حذف</Button>
            </div>}</td>
          </tr>
        })}</tbody>
      </table></Card>}

      {owner && member && <Card className="p-4">
        <h2 className="mb-1 font-semibold">صفحات {member.full_name}</h2>
        <p className="mb-3 text-xs text-muted">شيل العلامة لقفل الصفحة عليه. بيتطبق فورًا على الصفحة وعلى بياناتها (سجل العمليات، الأمان، حسابات الموظفين، الحضور، ضريبة الموبايل). باقي الصفحات محكومة بدوره.</p>
        {perms.isLoading && <State kind="loading" />}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {pagesFor(member.roles).map((n) => {
            const off = denied(member.id).has(n.to)
            return <label key={n.to} className="flex items-center gap-2 rounded-[10px] border border-line px-3 py-2 text-sm">
              <input type="checkbox" className="h-4 w-4" checked={!off} disabled={toggle.isPending}
                onChange={(e) => toggle.mutate({ user: member.id, page: n.to, allowed: e.target.checked ? null : false })} />
              <span>{n.label}</span>
              {off && <span className="ms-auto"><Chip tone="danger">مقفولة</Chip></span>}
            </label>
          })}
        </div>
      </Card>}
      <Modal open={adding} onClose={() => setAdding(false)} title="إضافة مستخدم"
        footer={<><Button onClick={() => setAdding(false)}>إلغاء</Button><Button variant="primary" disabled={add.isPending || formInvalid} onClick={() => { setNotice(null); add.mutate() }}>{add.isPending ? '...' : 'إضافة'}</Button></>}>
        <div className="space-y-3">
          <ErrorText error={add.error} />
          <Field label="الاسم"><input className={inputCls} dir="auto" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
          <Field label="الوظيفة (اختياري)"><input className={inputCls} dir="auto" value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} /></Field>
          <Field label="اسم المستخدم" hint={unameError ?? 'إنجليزي صغير وأرقام فقط، 3 أحرف على الأقل. بيستخدمه للدخول.'}><input className={`${inputCls} ${unameError ? '!border-red-500' : ''}`} aria-invalid={unameError !== null} dir="ltr" autoCapitalize="none" autoComplete="off" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Field>
          <Field label="كلمة المرور" hint={passError ?? '8 أحرف على الأقل.'}><input className={`${inputCls} ${passError ? '!border-red-500' : ''}`} aria-invalid={passError !== null} dir="ltr" type="text" autoComplete="off" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <Field label="الدور"><select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {(['manager', 'cashier', 'warehouse', 'accountant', 'technician', 'web_admin'] as AppRole[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select></Field>
        </div>
      </Modal>
      {!owner && <p className="text-xs text-muted">تعديل صفحات الأشخاص للمالك فقط.</p>}
    </div>
  )
}
