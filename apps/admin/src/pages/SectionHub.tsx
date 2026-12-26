import { useEffect } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Icon, PageHeader } from '../components/ui'
import { rememberSection, TILE } from '../lib/sections'
import { useVisibleSections } from '../lib/useSections'

/** A section screen: big icon tiles for every page in the section, like the old system's button screens. */
export default function SectionHub() {
  const { id } = useParams()
  const sections = useVisibleSections()
  const section = sections.find((s) => s.id === id)
  useEffect(() => { if (section) rememberSection(section.id) }, [section])
  if (!section) return <Navigate to="/" replace />

  return (
    <div>
      <PageHeader title={section.label} subtitle="اختار الشاشة اللي عايز تفتحها" />

      {section.flow && (
        <ol aria-label="ترتيب الشغل" className="mb-6 flex flex-wrap items-center gap-2 text-sm">
          {section.flow.map((step, i) => (
            <li key={step} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden="true" className="text-muted">‹</span>}
              <span className="glass flex items-center gap-2 rounded-full py-1.5 pe-4 ps-1.5">
                <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/15 text-xs font-bold text-accent-ink">{i + 1}</span>
                {step}
              </span>
            </li>
          ))}
        </ol>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {section.items.map((n) => {
          const t = TILE[n.to]
          return (
            <Link key={n.to} to={n.to} onClick={() => rememberSection(section.id)}
              className="glass tile group flex min-h-[148px] flex-col items-center justify-center gap-2 rounded-[24px] p-4 text-center transition duration-300 hover:-translate-y-1 active:scale-[0.97]">
              <span className="tile-ico flex h-14 w-14 items-center justify-center rounded-2xl  transition group-hover:scale-110">
                <Icon name={t?.icon ?? n.icon} className="h-7 w-7" />
              </span>
              <span className="text-[15px] font-bold leading-snug">{n.label}</span>
              {t && <span className="text-xs leading-snug text-muted">{t.desc}</span>}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
