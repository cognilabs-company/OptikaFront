/**
 * Unsaved work (a count sheet, transfer lines, stock rows) is never dropped silently: leaving the page in the app,
 * closing or reloading the tab, switching the branch or logging out asks first.
 */
import { useEffect, useState } from 'react'
import { useBlocker } from 'react-router-dom'

const MESSAGE = "Saqlanmagan o'zgarishlar bor. Chiqsangiz, ular yo'qoladi. Davom etasizmi?"

// screens with unsaved work right now (module state: read only by the confirm below, never rendered)
const dirtyScreens = new Set<symbol>()

/** For actions outside routing (branch switch, logout): true = go ahead. */
export function confirmDiscard(): boolean {
  return dirtyScreens.size === 0 || window.confirm(MESSAGE)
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
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm(MESSAGE)) blocker.proceed()
    else blocker.reset()
  }, [blocker])
}
