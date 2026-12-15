import { create } from 'zustand'

import type { SessionSummary } from '@/api/types'
import { onIdentityChange } from '@/lib/identity'

/** The Z report of a just-closed session stays on screen until the cashier dismisses it. */
interface PosUi {
  closed: { registerId: string; z: SessionSummary } | null
  showClosed: (registerId: string, z: SessionSummary) => void
  dismissClosed: () => void
}

export const usePosUi = create<PosUi>()((set) => ({
  closed: null,
  showClosed: (registerId, z) => set({ closed: { registerId, z } }),
  dismissClosed: () => set({ closed: null }),
}))

onIdentityChange(() => usePosUi.setState({ closed: null }))
