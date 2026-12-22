import { useEffect, useSyncExternalStore } from 'react'

/**
 * Fullscreen for the POS terminal. Browsers grant it only right after a user gesture and never remember it, so a
 * terminal that reopens in POS mode cannot go fullscreen by itself: `useRestoreFullscreen` does it on the first touch.
 */
const DISPLAY = '(display-mode: fullscreen)' // also true for F11 and kiosk mode, where fullscreenElement is empty

const isFullscreen = () => Boolean(document.fullscreenElement) || window.matchMedia(DISPLAY).matches

let pending = false

export async function enterFullscreen() {
  if (pending || isFullscreen() || !document.documentElement.requestFullscreen) return
  pending = true
  try {
    await document.documentElement.requestFullscreen()
  } catch {
    // refused: no recent gesture, or an embedded view
  } finally {
    pending = false
  }
}

export function exitFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
}

function subscribe(onChange: () => void) {
  const query = window.matchMedia(DISPLAY)
  document.addEventListener('fullscreenchange', onChange)
  query.addEventListener('change', onChange)
  return () => {
    document.removeEventListener('fullscreenchange', onChange)
    query.removeEventListener('change', onChange)
  }
}

export const useIsFullscreen = () => useSyncExternalStore(subscribe, isFullscreen)

export const canFullscreen = () => Boolean(document.fullscreenEnabled)

/** The till's browser policy lets this site go fullscreen with no gesture (scripts/kassa-fullscreen.ps1). */
async function automaticAllowed(): Promise<boolean> {
  try {
    const descriptor = { name: 'fullscreen', allowWithoutGesture: true } as unknown as PermissionDescriptor
    return (await navigator.permissions.query(descriptor)).state === 'granted'
  } catch {
    return false // the browser does not know this permission
  }
}

/**
 * While `enabled`: go fullscreen now if the browser allows it (the login click still counts), else on the first
 * click or key press. With the browser policy no touch is needed: Chrome still refuses for some seconds after the last
 * fullscreen ended, so keep trying for a while. Once it has worked it stops, so leaving with Esc is respected.
 */
export function useRestoreFullscreen(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !canFullscreen()) return
    let timer: number | undefined
    let retry: number | undefined
    let stopped = false
    const stop = () => {
      stopped = true
      window.clearInterval(retry)
      window.clearTimeout(timer)
      window.removeEventListener('click', onGesture, true)
      window.removeEventListener('keydown', onGesture, true)
      document.removeEventListener('fullscreenchange', stop)
    }
    // after the click's own handlers: if it was "ERP ga qaytish", `stop` has already cancelled this
    const onGesture = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => void enterFullscreen(), 0)
    }
    window.addEventListener('click', onGesture, true)
    window.addEventListener('keydown', onGesture, true)
    // any change means it was entered. Do not look at fullscreenElement: on a busy PC the event comes late, when the
    // user may have left already, and the next click would throw them back in
    document.addEventListener('fullscreenchange', stop)
    if (document.fullscreenElement) stop()
    else {
      void enterFullscreen()
      void automaticAllowed().then((allowed) => {
        if (!allowed || stopped) return
        let left = 15
        retry = window.setInterval(() => {
          if (left-- > 0) void enterFullscreen()
          else window.clearInterval(retry)
        }, 1000)
      })
    }
    return stop
  }, [enabled])
}
