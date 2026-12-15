import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { onIdentityChange } from '@/lib/identity'

/** UI state only. Server data lives in TanStack Query; the session token is an httpOnly cookie. */
interface UiState {
  branchId: string | null // the branch the user chose to work in (not a secret: it's just a preference)
  sidebarOpen: boolean
  navCollapsed: boolean // desktop: icon rail instead of the full menu (a preference, kept across sessions)
  toggleNav: () => void
  navOpen: Record<string, boolean> // sidebar sections the user opened or closed (absent = open only when current)
  setNavOpen: (section: string, open: boolean) => void
  setBranchId: (id: string) => void
  toggleSidebar: () => void
  closeSidebar: () => void
  reset: () => void
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      branchId: null,
      sidebarOpen: false,
      navCollapsed: false,
      toggleNav: () => set((s) => ({ navCollapsed: !s.navCollapsed })),
      navOpen: {},
      setNavOpen: (section, open) => set((s) => ({ navOpen: { ...s.navOpen, [section]: open } })),
      setBranchId: (branchId) => set({ branchId }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      closeSidebar: () => set({ sidebarOpen: false }),
      reset: () => set({ branchId: null, sidebarOpen: false }), // the menu width is the terminal's, not the user's
    }),
    { name: 'optika-ui', partialize: (s) => ({ branchId: s.branchId, navCollapsed: s.navCollapsed, navOpen: s.navOpen }) },
  ),
)

// the next person at this terminal starts with their own default branch
onIdentityChange(() => useUi.getState().reset())
