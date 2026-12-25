import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { useEffect, useEffectEvent } from 'react'
import { useOutletContext } from 'react-router-dom'

import type { Register, Session } from '@/api/types'

import { showBackButton } from '../telegram'

export interface TgPosContext {
  register: Register
  session: Session
}

/** The till and its open shift (TgPos draws the screens only once both are known). */
export const useTgPos = () => useOutletContext<TgPosContext>()

/** The refresh button: everything on the screen, and the shift itself, which the computer may have closed. */
export function usePosRefresh() {
  const qc = useQueryClient()
  const queryKey = ['pos']
  return { refreshing: useIsFetching({ queryKey }) > 0, onRefresh: () => void qc.invalidateQueries({ queryKey }) }
}

/** Telegram's back button (and Android's back gesture) for as long as `on`. */
export function useBack(on: boolean, onBack: () => void) {
  const back = useEffectEvent(onBack)
  useEffect(() => (on ? showBackButton(() => back()) : undefined), [on])
}
