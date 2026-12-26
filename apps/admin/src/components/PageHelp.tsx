import { useState } from 'react'
import { HELP } from '../lib/help'
import { Modal } from './ui'

/** "شرح الصفحة" button + popup: what the page is for, the steps, and a note. Renders nothing for pages without help text. */
export default function PageHelp({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false)
  const key = pathname === '/' ? '/' : Object.keys(HELP).find((p) => p !== '/' && (pathname === p || pathname.startsWith(`${p}/`)))
  const h = key ? HELP[key] : undefined
  if (!h) return null
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
        className="btn-glass inline-flex items-center gap-2 rounded-full py-1.5 pe-4 ps-1.5 text-sm active:scale-[0.97]">
        <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent-ink">؟</span>
        شرح الصفحة
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={`شرح: ${h.title}`}>
        <div className="space-y-5 text-sm leading-7">
          <section>
            <h3 className="mb-1 font-bold">الصفحة دي لإيه؟</h3>
            <p className="text-muted">{h.purpose}</p>
          </section>
          <section>
            <h3 className="mb-2 font-bold">الخطوات</h3>
            <ol className="space-y-2">
              {h.steps.map((s, i) => (
                <li key={s} className="flex gap-3">
                  <span aria-hidden="true" className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/15 text-xs font-bold text-accent-ink">{i + 1}</span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </section>
          {h.note && (
            <section className="rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3">
              <h3 className="mb-1 font-bold text-warn">خد بالك</h3>
              <p>{h.note}</p>
            </section>
          )}
        </div>
      </Modal>
    </>
  )
}
