/**
 * Unsaved work (a count sheet, transfer lines, stock rows) is never dropped silently: leaving the page in the app,
 * closing or reloading the tab, switching the branch or logging out asks first.
 */
import { useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router-dom'

import { confirmAction } from '@/lib/confirm'

const ASK = {
  title: "Saqlanmagan o'zgarishlar bor",
  message: "Chiqsangiz, ular yo'qoladi. Davom etasizmi?",
  confirmLabel: 'Ha, chiqish',
  cancelLabel: 'Sahifada qolish',
} as const

// screens with unsaved work right now (module state: read only by the confirm below, never rendered)
const dirtyScreens = new Set<symbol>()

/** For actions outside routing (branch switch, logout): true = go ahead. */
export async function confirmDiscard(): Promise<boolean> {
  return dirtyScreens.size === 0 || confirmAction(ASK)
}

/** One per page: React Router serves one blocker per navigation (two dirty guards would ask twice). */
export function useUnsavedGuard(dirty: boolean) {
  const [token] = useState(() => Symbol('unsaved'))

  useEffect(() => {
    if (!dirty) return
    dirtyScreens.add(token)
    // the browser shows its own prompt (returnValue: older Safari/Firefox)
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      dirtyScreens.delete(token)
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [dirty, token])

  // in-app navigation to another page; /login means the session already ended (logout asked before that)
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname && nextLocation.pathname !== '/login',
  )
  const asking = useRef(false) // the blocker object changes on re-render while the modal is open: ask once
  useEffect(() => {
    if (blocker.state !== 'blocked' || asking.current) return
    asking.current = true
    void confirmAction(ASK).then((ok) => {
      asking.current = false
      if (ok) blocker.proceed()
      else blocker.reset()
    })
  }, [blocker])
}
