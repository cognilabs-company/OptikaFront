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

/** Telegram's back button (and Android's back gesture) for as long as `on`. */
export function useBack(on: boolean, onBack: () => void) {
  const back = useEffectEvent(onBack)
  useEffect(() => (on ? showBackButton(() => back()) : undefined), [on])
}
