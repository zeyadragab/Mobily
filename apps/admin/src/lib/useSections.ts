import { useMemo } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { NAV } from './roles'
import { SECTIONS, type Section } from './sections'
import { hiddenByModules, useStoreSettings } from './store'

export type VisibleSection = Section & { items: (typeof NAV)[number][] }

/** Sections with only the pages this user may open (role, owner lock, hidden module). Empty sections drop out. */
export function useVisibleSections(): VisibleSection[] {
  const { hasRole, canPage } = useAuth()
  const store = useStoreSettings()
  const hidden = hiddenByModules(store.data)
  return useMemo(
    () =>
      SECTIONS.map((s) => ({
        ...s,
        items: s.pages
          .map((p) => NAV.find((n) => n.to === p))
          .filter((n): n is (typeof NAV)[number] => !!n && !n.soon && hasRole(...n.roles) && canPage(n.to) && !hidden.has(n.to)),
      })).filter((s) => s.items.length > 0),
    // hasRole/canPage change identity with the session; hidden is a fresh Set each render so key on the settings data
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasRole, canPage, store.data],
  )
}
