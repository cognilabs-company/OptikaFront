import { create } from 'zustand'

/**
 * The <dialog>s open right now, the topmost last. Nothing outside an open modal dialog can be drawn over it or
 * clicked, so whatever must stay on top (toasts) is rendered inside the topmost one.
 */
const useLayers = create<{ dialogs: readonly HTMLDialogElement[] }>(() => ({ dialogs: [] }))

export function enterTopLayer(d: HTMLDialogElement) {
  useLayers.setState((s) => ({ dialogs: [...s.dialogs.filter((x) => x !== d), d] }))
}

export function leaveTopLayer(d: HTMLDialogElement) {
  if (useLayers.getState().dialogs.includes(d)) useLayers.setState((s) => ({ dialogs: s.dialogs.filter((x) => x !== d) }))
}

export const topDialog = (): HTMLDialogElement | undefined => useLayers.getState().dialogs.at(-1)
export const useTopDialog = (): HTMLDialogElement | undefined => useLayers((s) => s.dialogs.at(-1))
