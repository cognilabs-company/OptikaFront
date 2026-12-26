import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { onIdentityChange } from '@/lib/identity'

/** UI state only. Server data lives in TanStack Query; the session token is an httpOnly cookie. */
interface UiState {
  branchId: string | null // the main branch: the till and new documents write to it (not a secret: just a preference)
  shownBranchIds: string[] // ticked in the menu: lists and reports cover them. Read both through useCurrentBranch,
  // which drops what the user may no longer see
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
  setBranches: (main: string, shown: string[]) => void
  toggleSidebar: () => void
  closeSidebar: () => void
  reset: () => void
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      branchId: null,
      shownBranchIds: [],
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
      setBranches: (branchId, shownBranchIds) => set({ branchId, shownBranchIds }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      closeSidebar: () => set({ sidebarOpen: false }),
      reset: () => set({ branchId: null, shownBranchIds: [], sidebarOpen: false }), // the menu width is the terminal's, not the user's
    }),
    { name: 'optika-ui', partialize: (s) => ({ branchId: s.branchId, shownBranchIds: s.shownBranchIds, navCollapsed: s.navCollapsed, navOpen: s.navOpen, posMode: s.posMode }) },
  ),
)

// the next person at this terminal starts with their own default branch
onIdentityChange(() => useUi.getState().reset())
