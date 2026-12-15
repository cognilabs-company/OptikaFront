import { create } from 'zustand'
import { persist } from 'zustand/middleware'

import { onIdentityChange } from '@/lib/identity'

/** UI state only. Server data lives in TanStack Query; the session token is an httpOnly cookie. */
interface UiState {
  branchId: string | null // the branch the user chose to work in (not a secret: it's just a preference)
  sidebarOpen: boolean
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
      setBranchId: (branchId) => set({ branchId }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      closeSidebar: () => set({ sidebarOpen: false }),
      reset: () => set({ branchId: null, sidebarOpen: false }),
    }),
    { name: 'optika-ui', partialize: (s) => ({ branchId: s.branchId }) },
  ),
)

// the next person at this terminal starts with their own default branch
onIdentityChange(() => useUi.getState().reset())
