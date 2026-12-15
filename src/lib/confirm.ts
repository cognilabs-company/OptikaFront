import { create } from 'zustand'

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  /** danger: irreversible (cancel a sale, refund, Z-close); focus starts on "cancel" */
  tone?: 'danger' | 'primary'
}

interface Pending extends ConfirmOptions {
  resolve: (ok: boolean) => void
}

export const useConfirmStore = create<{ queue: Pending[] }>(() => ({ queue: [] }))

/**
 * Asks before a dangerous action, in our own modal (never the browser's confirm(): it blocks the page,
 * can't be styled and looks different in every browser). Resolves true = go ahead.
 */
export function confirmAction(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    useConfirmStore.setState((s) => ({ queue: [...s.queue, { ...opts, resolve }] }))
  })
}

export function settle(ok: boolean) {
  const [head, ...rest] = useConfirmStore.getState().queue
  if (!head) return
  useConfirmStore.setState({ queue: rest })
  head.resolve(ok)
}

