import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { useQueryClient } from '@tanstack/react-query'
import { aiMakeFilter, askAssistant, LimitError, useAiAccess, type AssistantAction, type ChatMsg } from '../lib/assistant'
import { FIELD_INFO, FIELD_KEYS, describeFilter, filterIsEmpty, headerKey, parseFilterLocal, sanitizeFilter } from '../lib/aiTasks'
import { supabase } from '../lib/supabase'
import { answerLocal } from '../lib/localAssistant'
import { NAV } from '../lib/roles'
import { hiddenByModules, useStoreSettings } from '../lib/store'

type Turn = ChatMsg & { actions?: AssistantAction[]; ai?: boolean }

const IMPORT_INTENT = /(اضيف|ضيف|اضافه|استورد|استيراد|ارفع|رفع|اعمل|انشئ|ادخل|حمل).*(اكسل|excel|xlsx|csv|ملف|شيت|جدول)|(اكسل|excel|xlsx|csv|شيت).*(منتج|اصناف|صنف|بضاعه)|(الحقول|الاعمده|اعمده).*(مطلوب|لازم|المنتج|الاستيراد)/
const FILTER_VERB = /(^| )(فلتر|فلتره|اعرض|عرض|وريني|ورني|هات|اظهر|رتب)( |$)|^(عايز|عاوز|ممكن) (اشوف|اعرف)/
const PRODUCT_WORD = /(منتج|منتجات|اصناف|صنف|موبايل|موبايلات|اكسسوار|كفر|شاحن|سماع|مخزون|ماركه|قسم)/

const SUGGESTIONS = ['ازاي أعمل فاتورة بيع؟', 'ازاي أفتح الوردية؟', 'ازاي أستقبل جهاز صيانة؟', 'فين أشوف المخزون؟']

/**
 * Floating help chat. It answers from the system's own help text first (instant, free, offline).
 * Only when nothing there fits does it ask the AI, which is itself limited to this system.
 * It cannot read store data or change anything.
 */
export default function Assistant() {
  const [open, setOpen] = useState(false)
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const { pathname } = useLocation()
  const { roles, hasRole, canPage } = useAuth()
  const store = useStoreSettings()
  const navigate = useNavigate()
  const access = useAiAccess()
  const qc = useQueryClient()
  const aiOn = access.data?.ai !== false
  const left = access.data?.ai && access.data.limit != null ? Math.max(0, access.data.limit - (access.data.used ?? 0)) : null
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [turns, busy, open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  /** Owner/manager tasks that need the products page: smart import and "show me X" filters. Null = not a task. */
  async function tryTask(q: string, can: (p: string) => boolean): Promise<Turn | null> {
    if (!can('/products')) return null
    const t = headerKey(q)
    if (IMPORT_INTENT.test(t) && hasRole('owner', 'manager')) {
      const need = FIELD_KEYS.filter((k) => FIELD_INFO[k].required).map((k) => FIELD_INFO[k].ar).join('، ')
      const opt = FIELD_KEYS.filter((k) => !FIELD_INFO[k].required).map((k) => FIELD_INFO[k].ar).join('، ')
      return { role: 'assistant', text: `تمام. ارفع ملف Excel (xlsx) أو CSV وأنا أطابق الأعمدة وأولّد الأكواد الفريدة وأفحص كل صف قبل ما يتكتب أي حاجة.\n\nالحقول اللازمة: ${need}.\nاختيارية: ${opt}.\nأول صف في الملف لازم يكون عناوين الأعمدة بأي اسم عربي أو إنجليزي. الـ SKU والباركود لو فاضيين بيتولّدوا فريدين.`, actions: [{ path: '/products?ai=import', label: 'ابدأ الاستيراد الذكي' }] }
    }
    if (!FILTER_VERB.test(t)) return null
    const [c, b] = await Promise.all([supabase.from('categories').select('name'), supabase.from('products').select('brand')])
    const categories = (c.data ?? []).map((x: { name: string }) => x.name)
    const brands = [...new Set((b.data ?? []).map((x: { brand: string | null }) => (x.brand ?? '').trim()).filter(Boolean))]
    let f = parseFilterLocal(q, { categories, brands })
    let ai = false
    if (aiOn && filterIsEmpty(f) && PRODUCT_WORD.test(t)) {
      try { f = sanitizeFilter(await aiMakeFilter(q, categories, brands)); ai = true } catch { /* offline answer below */ }
      void qc.invalidateQueries({ queryKey: ['ai-access'] })
    }
    if (filterIsEmpty(f)) return null
    return { role: 'assistant', ai, text: `جهّزت الفلتر: ${describeFilter(f)}`, actions: [{ path: `/products?f=${encodeURIComponent(JSON.stringify(f))}`, label: 'اعرض النتيجة في المنتجات' }] }
  }

  async function send(raw: string) {
    const q = raw.trim().slice(0, 500)
    if (!q || busy) return
    const hidden = hiddenByModules(store.data)
    const allowed = (p: string) => {
      const n = NAV.find((x) => x.to === p)
      return !!n && hasRole(...n.roles) && canPage(p) && !hidden.has(p)
    }
    const asked: Turn[] = [...turns, { role: 'user', text: q }]
    setText('')
    setBusy(true)
    let task: Turn | null = null
    try { task = await tryTask(q, allowed) } catch { task = null }
    setBusy(false)
    if (task) { setTurns([...asked, task]); return }
    const local = answerLocal(q, { allowed }, roles)
    if (local.matched) {
      setTurns([...asked, { role: 'assistant', text: local.text, actions: local.actions }])
      return
    }
    if (!aiOn) { setTurns([...asked, { role: 'assistant', text: local.text }]); return }
    setTurns(asked)
    setBusy(true)
    try {
      const history = asked.map(({ role, text }) => ({ role, text }))
      const r = await askAssistant(history, pathname)
      setTurns([...asked, { role: 'assistant', text: r.reply, actions: r.actions, ai: true }])
    } catch (e) {
      // The AI is a bonus: if it is off or busy, the offline answer (a polite refusal with examples) still stands.
      // Hitting the daily limit is different: say so, because the person should know why it stopped.
      setTurns([...asked, { role: 'assistant', text: e instanceof LimitError ? e.message : local.text }])
    } finally {
      void qc.invalidateQueries({ queryKey: ['ai-access'] })
      setBusy(false)
    }
  }

  // The owner can hide the assistant for whole roles (Settings → المساعد الذكي).
  if (access.data && !access.data.assistant) return null

  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="مساعد النظام"
        className="btn-glass fixed bottom-4 end-4 z-40 flex items-center gap-2 rounded-full py-2 pe-4 ps-2 text-sm font-semibold shadow-lg active:scale-95">
        <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-accent-fg">✦</span>
        مساعد النظام
      </button>

      {open && (
        <section role="dialog" aria-label="مساعد النظام"
          className="glass glass--thick fixed bottom-20 end-4 z-40 flex h-[min(560px,calc(100dvh-110px))] w-[min(380px,calc(100vw-32px))] animate-rise flex-col overflow-hidden rounded-3xl">
          <header className="flex items-center justify-between border-b border-line/70 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold">مساعد النظام</h2>
              <p className="text-xs text-muted">بشرح البرنامج وبوجّهك للصفحة المناسبة</p>
            </div>
            <div className="flex items-center gap-2">
              {turns.length > 0 && (
                <button type="button" onClick={() => setTurns([])} className="text-xs text-muted underline">محادثة جديدة</button>
              )}
              <button type="button" aria-label="إغلاق" onClick={() => setOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-muted/15 text-xs text-muted hover:bg-danger hover:text-white">✕</button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm leading-7" aria-live="polite">
            {turns.length === 0 && (
              <div className="space-y-3">
                <p className="text-muted">اسألني عن أي صفحة أو عملية في النظام، أو قولي عايز تعمل إيه وأوريك الخطوات.</p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => void send(s)} className="btn-glass rounded-full px-3 py-1 text-xs active:scale-95">{s}</button>
                  ))}
                </div>
              </div>
            )}
            {turns.map((t, i) => (
              <div key={i} className={t.role === 'user' ? 'flex justify-start' : 'flex justify-end'}>
                <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 ${t.role === 'user' ? 'bg-accent text-accent-fg' : 'bg-fill-2'}`} dir="auto">
                  {t.text}
                  {t.actions?.map((a) => (
                    <button key={a.path} type="button" onClick={() => { navigate(a.path); setOpen(false) }}
                      className="btn-glass mt-2 block rounded-full px-3 py-1 text-xs font-semibold text-fg active:scale-95">
                      افتح: {a.label} ‹
                    </button>
                  ))}
                  {t.ai && <p className="mt-1 text-[11px] text-muted">رد بالذكاء الاصطناعي، راجع الخطوات قبل التنفيذ.</p>}
                </div>
              </div>
            ))}
            {busy && <p className="text-xs text-muted">بدوّر في النظام…</p>}
            <div ref={end} />
          </div>

          <form className="flex gap-2 border-t border-line/70 p-3" onSubmit={(e) => { e.preventDefault(); void send(text) }}>
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="اكتب سؤالك…" aria-label="سؤالك"
              className="min-w-0 flex-1 rounded-full border border-line bg-bg/60 px-4 py-2 text-sm outline-none focus:border-accent" />
            <button type="submit" disabled={busy || !text.trim()}
              className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-fg disabled:opacity-50 active:scale-95">إرسال</button>
          </form>
          <p className="px-4 pb-2 text-center text-[11px] text-muted">
            المساعد بيجاوب عن النظام بس.{left != null && ` باقي لك ${left} رد بالذكاء الاصطناعي النهاردة.`}
          </p>
        </section>
      )}
    </>
  )
}
