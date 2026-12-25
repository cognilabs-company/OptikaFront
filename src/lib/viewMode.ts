import { useLocation } from 'react-router-dom'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { useMe } from '@/api/auth'
import { CUSTOMER_BOT } from '@/lib/features'

/**
 * "To'liq" (full) shows what the client actually works with; "Demo" shows every page.
 * The list comes from the Odoo audit (docs/odoo-audit-2026-12-16.pdf, "Kerak emas"): sections the client never used.
 * Only the menu, the section tabs and the route are hidden: no code or data is removed, the backend is unchanged.
 */
export type ViewMode = 'full' | 'demo'

export const HIDDEN_IN_FULL: readonly { path: string; label: string; why: string }[] = [
  { path: '/purchase/customs', label: 'Xarid → ГТД (bojxona)', why: "Odoo'da 0 ta deklaratsiya: import qilinmaydi" },
  { path: '/catalog/pricelists', label: "Katalog → Narxlar ro'yxati", why: "Odoo'da faqat \"Default\", bitta narx" },
  // without the customers' bot the page is off in both modes
  ...(CUSTOMER_BOT ? [{ path: '/crm/faq', label: 'Call-center → Savol-javob (FAQ)', why: "Odoo'da FAQ 0 ta" }] : []),
  { path: '/accounting/statement', label: 'Buxgalteriya → Akt sverki', why: "Odoo'da 0 marta ishlatilgan" },
  { path: '/accounting/rates', label: 'Buxgalteriya → Valyuta kurslari', why: "hammasi so'mda, kurs avtomatik keladi" },
  {
    path: '/accounting/interbranch',
    label: 'Buxgalteriya → Filiallararo qarzlar',
    why: 'filiallar bitta kompaniya: ular orasida qarz yo\'q',
  },
  { path: '/settings/regions', label: 'Sozlamalar → Viloyat va tumanlar', why: "Odoo'da 0 ta" },
]

/** The page (or anything under it) is hidden in full mode. */
export function hiddenInFull(pathname: string): boolean {
  return HIDDEN_IN_FULL.some((h) => pathname === h.path || pathname.startsWith(`${h.path}/`))
}

interface ModeState {
  byUser: Record<string, ViewMode> // the choice is the user's, not the terminal's
  set: (userId: string, mode: ViewMode) => void
}

const useModeStore = create<ModeState>()(
  persist(
    (set) => ({
      byUser: {},
      set: (userId, mode) => set((s) => ({ byUser: { ...s.byUser, [userId]: mode } })),
    }),
    { name: 'optika-view-mode' },
  ),
)

/** The signed-in user's mode (always full except for superusers) and its setter. */
export function useViewMode(): [ViewMode, (m: ViewMode) => void] {
  const me = useMe().data
  const userId = me?.user.id
  const isSuperuser = Boolean(me?.user.is_superuser)
  const stored = useModeStore((s) => (userId ? s.byUser[userId] : undefined)) ?? 'full'
  const setMode = useModeStore((s) => s.set)
  return [isSuperuser ? stored : 'full', (m) => isSuperuser && userId && setMode(userId, m)]
}

/** `hidden(path)`: true when the current mode hides that page (for menus and tabs). */
export function useHiddenPage(): (path: string) => boolean {
  const [mode] = useViewMode()
  return (path) => mode === 'full' && hiddenInFull(path)
}

/** The page being shown is hidden by the current mode. */
export function useCurrentPageHidden(): boolean {
  const hidden = useHiddenPage()
  return hidden(useLocation().pathname)
}
