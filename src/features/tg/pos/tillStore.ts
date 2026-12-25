import { create } from 'zustand'

interface OpenedTill {
  /** The card whose PIN was entered; null: ask for it */
  employeeId: string | null
  registerId: string | null
  unlock: (employeeId: string) => void
  chooseRegister: (registerId: string) => void
}

/**
 * Whose till is open on this phone. Kept above the till's screens, so a look at the balance or a job does not ask for
 * the PIN again; in memory only, so opening the app anew does: the phone may be in someone else's hands.
 */
export const useOpenedTill = create<OpenedTill>((set) => ({
  employeeId: null,
  registerId: null,
  unlock: (employeeId) => set({ employeeId, registerId: null }),
  chooseRegister: (registerId) => set({ registerId }),
}))
