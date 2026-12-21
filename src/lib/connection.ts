import { create } from 'zustand'

export type ConnectionStatus = 'online' | 'offline' | 'restored'
export type OfflineReason = 'network' | 'server'

interface ConnectionState {
  status: ConnectionStatus
  reason: OfflineReason
  probing: boolean
}

const PROBE_URL = '/api/v1/health'
const PROBE_INTERVAL_MS = 4_000
const PROBE_TIMEOUT_MS = 5_000
const RESTORED_VISIBLE_MS = 3_000

function initialStatus(): ConnectionStatus {
  if (typeof navigator === 'undefined') return 'online'
  return navigator.onLine ? 'online' : 'offline'
}

export const useConnectionStore = create<ConnectionState>()(() => ({
  status: initialStatus(),
  reason: 'network',
  probing: false,
}))

let probeTimer: ReturnType<typeof setInterval> | null = null
let restoredTimer: ReturnType<typeof setTimeout> | null = null
let activeProbe: Promise<boolean> | null = null
let initialized = false
let cleanupListeners: (() => void) | null = null

function clearRestoredTimer(): void {
  if (restoredTimer !== null) {
    clearTimeout(restoredTimer)
    restoredTimer = null
  }
}

function stopProbingLoop(): void {
  if (probeTimer !== null) {
    clearInterval(probeTimer)
    probeTimer = null
  }
}

function startProbingLoop(): void {
  if (probeTimer !== null || typeof window === 'undefined') return
  probeTimer = setInterval(() => {
    void probeConnection()
  }, PROBE_INTERVAL_MS)
}

/**
 * Transitions state to online; if we were offline, briefly shows the green
 * "restored" pill so the cashier knows connectivity is back.
 */
export function markConnectionOnline(): void {
  stopProbingLoop()
  const prev = useConnectionStore.getState().status
  if (prev === 'online') return
  if (prev === 'restored') return

  clearRestoredTimer()
  useConnectionStore.setState({ status: 'restored', probing: false })
  restoredTimer = setTimeout(() => {
    restoredTimer = null
    if (useConnectionStore.getState().status === 'restored') {
      useConnectionStore.setState({ status: 'online' })
    }
  }, RESTORED_VISIBLE_MS)
}

/** Marks the connection as offline/unreachable and starts the active recovery probe loop. */
export function markConnectionOffline(reason: OfflineReason = 'network'): void {
  clearRestoredTimer()
  const prev = useConnectionStore.getState()
  if (prev.status !== 'offline' || prev.reason !== reason) {
    useConnectionStore.setState({ status: 'offline', reason })
  }
  startProbingLoop()
}

/**
 * Actively checks `/api/v1/health` with a short timeout (no cookies, no Axios interceptors).
 * Any HTTP response below 500 (including 404 on dev proxy without rewrite) proves the server is reachable;
 * 502/503/504, Vercel proxy errors, timeouts, and network errors keep the banner visible and probing.
 */
export function probeConnection(): Promise<boolean> {
  if (activeProbe) return activeProbe
  if (typeof fetch === 'undefined') return Promise.resolve(true)

  useConnectionStore.setState({ probing: true })
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)

  activeProbe = fetch(PROBE_URL, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'omit',
    signal: controller.signal,
  })
    .then((res) => {
      const proxyError = res.headers.has('x-vercel-error')
      const reachable = !proxyError && res.status < 500
      if (reachable) {
        markConnectionOnline()
      } else {
        markConnectionOffline('server')
      }
      return reachable
    })
    .catch(() => {
      const reason: OfflineReason =
        typeof navigator !== 'undefined' && !navigator.onLine ? 'network' : 'server'
      markConnectionOffline(reason)
      return false
    })
    .finally(() => {
      clearTimeout(timeout)
      activeProbe = null
      useConnectionStore.setState({ probing: false })
    })

  return activeProbe
}

/** Subscribes once to browser online/offline and tab visibility events. */
export function initConnectionMonitor(): () => void {
  if (typeof window === 'undefined') return () => undefined
  if (initialized) return cleanupListeners ?? (() => undefined)
  initialized = true

  const onOffline = (): void => {
    markConnectionOffline('network')
  }
  const onOnline = (): void => {
    void probeConnection()
  }
  const onVisibility = (): void => {
    if (document.visibilityState === 'visible' && useConnectionStore.getState().status === 'offline') {
      void probeConnection()
    }
  }

  window.addEventListener('offline', onOffline)
  window.addEventListener('online', onOnline)
  document.addEventListener('visibilitychange', onVisibility)

  // If the page booted while offline (or OS lied about offline), verify actively.
  if (useConnectionStore.getState().status === 'offline') {
    startProbingLoop()
    void probeConnection()
  }

  cleanupListeners = () => {
    window.removeEventListener('offline', onOffline)
    window.removeEventListener('online', onOnline)
    document.removeEventListener('visibilitychange', onVisibility)
    stopProbingLoop()
    clearRestoredTimer()
    initialized = false
    cleanupListeners = null
  }
  return cleanupListeners
}
