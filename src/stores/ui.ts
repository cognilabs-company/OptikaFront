import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { onIdentityChange } from '@/lib/identity'

/** UI state only. Server data lives in TanStack Query; the session token is an httpOnly cookie. */
interface UiState {
  branchId: string | null // the branch the user chose to work in (not a secret: it's just a preference)
  sidebarOpen: boolean
  navCollapsed: boolean // desktop: icon rail instead of the full menu (a preference, kept across sessions)
  toggleNav: () => void
  posMode: boolean // dedicated touch/monoblock/tablet POS terminal mode (terminal preference)
  setPosMode: (on: boolean) => void
  togglePosMode: () => void
  navOpen: Record<string, boolean> // sidebar sections the user opened or closed (absent = open only when current);
  // opening one closes the others (accordion: the menu stays short)
  /** open: this section only (the current one, `active`, closes too); close: just this one */
  setNavOpen: (section: string, open: boolean, active?: string) => void
  /** entering another section: forget manual choices, so the new current section opens by itself */
  resetNavOpen: () => void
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
      posMode: false,
      setPosMode: (posMode) => set({ posMode }),
      togglePosMode: () => set((s) => ({ posMode: !s.posMode })),
      navOpen: {},
      setNavOpen: (section, open, active) =>
        set((s) => ({
          navOpen: open
            ? { [section]: true, ...(active && active !== section ? { [active]: false } : {}) }
            : { ...s.navOpen, [section]: false },
        })),
      resetNavOpen: () => set({ navOpen: {} }),
      setBranchId: (branchId) => set({ branchId }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      closeSidebar: () => set({ sidebarOpen: false }),
      reset: () => set({ branchId: null, sidebarOpen: false }), // the menu width is the terminal's, not the user's
    }),
    { name: 'optika-ui', partialize: (s) => ({ branchId: s.branchId, navCollapsed: s.navCollapsed, navOpen: s.navOpen, posMode: s.posMode }) },
  ),
)

// the next person at this terminal starts with their own default branch
onIdentityChange(() => useUi.getState().reset())
