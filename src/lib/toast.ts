import { create } from 'zustand'

export type ToastTone = 'ok' | 'danger' | 'warn' | 'info'

export interface ToastItem {
  id: number
  tone: ToastTone
  message: string
  durationMs: number
  /** when it was shown: the time bar goes on from there when the toast moves to another layer */
  at: number
}

let nextId = 1
const timers = new Map<number, number>()

export const useToastStore = create<{ items: ToastItem[] }>(() => ({ items: [] }))

function scheduleDismiss(id: number, ms: number) {
  const prev = timers.get(id)
  if (prev !== undefined) window.clearTimeout(prev)
  timers.set(
    id,
    window.setTimeout(() => dismissToast(id), ms),
  )
}

function push(tone: ToastTone, message: string, leastMs: number) {
  const id = nextId++
  const durationMs = Math.max(leastMs, Math.min(10_000, message.length * 70)) // a long text needs longer to read
  // the same text again replaces the one still on screen: pressing "Saqlash" five times is not five toasts
  useToastStore.setState((s) => ({
    items: [...s.items.filter((x) => x.message !== message).slice(-3), { id, tone, message, durationMs, at: Date.now() }],
  }))
  scheduleDismiss(id, durationMs)
}

export function pauseToast(id: number) {
  const t = timers.get(id)
  if (t !== undefined) {
    window.clearTimeout(t)
    timers.delete(id)
  }
}

export function resumeToast(id: number, remainingMs = 1800) {
  scheduleDismiss(id, remainingMs)
}

export function dismissToast(id: number) {
  const t = timers.get(id)
  if (t !== undefined) {
    window.clearTimeout(t)
    timers.delete(id)
  }
  useToastStore.setState((s) => ({ items: s.items.filter((x) => x.id !== id) }))
}

export const toast = {
  success: (message: string) => push('ok', message, 3200),
  error: (message: string) => push('danger', message, 5000),
  warning: (message: string) => push('warn', message, 4200),
  info: (message: string) => push('info', message, 3200),
}
