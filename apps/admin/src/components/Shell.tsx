import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { NAV, ROLE_LABEL } from '../lib/roles'
import { sectionIdFor } from '../lib/sections'
import { useVisibleSections, type VisibleSection } from '../lib/useSections'
import { Icon } from './ui'
import { useTheme } from '../lib/theme'
import { useRouteFx } from '../lib/fx'
import TopBar, { AlertBanner } from './TopBar'
import IdleLock from './IdleLock'
import PageHelp from './PageHelp'
import Assistant from './Assistant'
import { hiddenByModules, useStoreSettings } from '../lib/store'

function SectionNav({ sections, activeId, homeActive, onPick }: { sections: VisibleSection[]; activeId?: string; homeActive: boolean; onPick: () => void }) {
  return (
    <nav aria-label="التنقل الرئيسي" className="flex-1 space-y-2.5 overflow-y-auto px-3 py-3">
      <NavLink to="/" end onClick={onPick} aria-current={homeActive ? 'page' : undefined} className="sec-pill sec-pill--home">
        <Icon name="home" className="h-[18px] w-[18px]" />
        الرئيسية
      </NavLink>
      {sections.map((s) => (
        <Link key={s.id} to={`/s/${s.id}`} onClick={onPick} aria-current={s.id === activeId ? 'page' : undefined}
          className="sec-pill" style={{ ['--sc' as string]: s.color }}>
          {s.label}
        </Link>
      ))}
    </nav>
  )
}

export default function Shell() {
  const { roles, fullName, hasRole, canPage, signOut } = useAuth()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const { dark, toggle: toggleTheme } = useTheme()
  useRouteFx(pathname)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const store = useStoreSettings()
  const hiddenModules = hiddenByModules(store.data)
  const setupMissing = !!store.data && hasRole('owner', 'manager') && !(store.data.store_name.trim() && store.data.phone.trim() && store.data.address.trim())
  const items = NAV.filter((n) => hasRole(...n.roles) && canPage(n.to) && !hiddenModules.has(n.to))
  const sections = useVisibleSections()
  const activeId = pathname === '/' ? undefined : sectionIdFor(pathname, sections)
  const activeSection = sections.find((x) => x.id === activeId)
  const onHub = pathname.startsWith('/s/')
  const current = items.find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)))

  const brand = (
    <div className="flex items-center gap-3 px-5 pb-2 pt-5">
      <span aria-hidden="true" className="flex gap-1.5" dir="ltr">
        <i className="h-3 w-3 rounded-full bg-[#ff5f57]" />
        <i className="h-3 w-3 rounded-full bg-[#febc2e]" />
        <i className="h-3 w-3 rounded-full bg-[#28c840]" />
      </span>
      <span className="text-[15px] font-bold tracking-tight">إدارة المتجر</span>
    </div>
  )

  const user = (
    <div className="space-y-2.5 border-t border-line p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-accent/70 to-accent text-sm font-bold text-accent-fg shadow-soft [box-shadow:inset_0_0_0_1px_rgb(255_255_255/0.25)]">
          {(fullName || '؟').trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" dir="auto">{fullName || 'مستخدم'}</p>
          <p className="truncate text-xs text-muted">{roles.map((r) => ROLE_LABEL[r]).join('، ')}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={toggleTheme} aria-pressed={dark}
          className="btn-glass flex-1 rounded-full px-3 py-2 text-sm active:scale-[0.97]">
          {dark ? 'الوضع الفاتح' : 'الوضع الداكن'}
        </button>
        <button onClick={signOut}
          className="btn-glass flex-1 rounded-full px-3 py-2 text-sm active:scale-[0.97]">
          خروج
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen lg:flex">
      <IdleLock />
      <Assistant />
      <a href="#main" className="fixed start-4 top-[-60px] z-[100] rounded-xl bg-[var(--glass-thick)] px-4 py-2 text-fg focus:top-4">
        تخطي إلى المحتوى
      </a>

      <aside className="glass sticky top-3.5 m-3.5 hidden h-[calc(100dvh-28px)] w-64 shrink-0 animate-[reveal_900ms_var(--ease-io)_both] flex-col self-start rounded-[32px] lg:flex">
        {brand}
        <SectionNav sections={sections} activeId={activeId} homeActive={pathname === '/'} onPick={() => setOpen(false)} />
        {user}
      </aside>

      <header className="glass sticky top-2 z-20 mx-2 mt-2 flex items-center justify-between rounded-full py-2 ps-5 pe-2 lg:hidden">
        <span className="font-bold">{current?.label ?? activeSection?.label ?? 'إدارة المتجر'}</span>
        <button
          aria-label="القائمة"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="btn-glass rounded-full px-4 py-1.5 text-sm active:scale-95"
        >
          ☰
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-30 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 animate-fade bg-[var(--scrim)] backdrop-blur-sm" />
          <aside
            className="glass glass--thick absolute inset-y-3 start-3 flex w-72 max-w-[calc(100vw-24px)] animate-sheet flex-col rounded-[32px]"
            onClick={(e) => e.stopPropagation()}
          >
            {brand}
            <SectionNav sections={sections} activeId={activeId} homeActive={pathname === '/'} onPick={() => setOpen(false)} />
            {user}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <TopBar />
        <main id="main" tabIndex={-1} className="px-4 py-6 outline-none lg:px-8 lg:py-6">
          <AlertBanner />
          {setupMissing && pathname !== '/settings' && (
            <Link to="/settings" role="status"
              className="mb-4 block rounded-2xl border border-warn/40 bg-warn/10 px-4 py-3 text-sm text-warn">
              بيانات المتجر ناقصة (الاسم أو التليفون أو العنوان). الفواتير والإيصالات هتطبع من غيرها. <span className="underline">أكملها من الإعدادات ‹</span>
            </Link>
          )}
          {!onHub && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              {activeSection && pathname !== '/' ? (
                <Link to={`/s/${activeSection.id}`} className="btn-glass inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm active:scale-[0.97]">
                  <span aria-hidden="true">›</span> {activeSection.label}
                </Link>
              ) : <span />}
              <PageHelp pathname={pathname} />
            </div>
          )}
          <div key={pathname} className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
