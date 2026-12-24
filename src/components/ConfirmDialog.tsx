import { useEffect, useRef } from 'react'

import { IconAlert, IconInfo } from '@/components/icons'
import { Button } from '@/components/ui'
import { settle, useConfirmStore } from '@/lib/confirm'
import { enterTopLayer, leaveTopLayer } from '@/lib/topLayer'

/** Mounted once at the root. A native <dialog> gives the focus trap, Escape and the top layer for free. */
export function ConfirmHost() {
  const current = useConfirmStore((s) => s.queue[0])
  const ref = useRef<HTMLDialogElement>(null)
  const restore = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (current && !d.open) {
      restore.current = document.activeElement as HTMLElement | null
      d.showModal()
      enterTopLayer(d)
      d.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    } else if (!current && d.open) {
      leaveTopLayer(d)
      d.close()
      restore.current?.focus?.()
    }
  }, [current])

  const danger = current?.tone !== 'primary'
  return (
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby="confirm-title"
      aria-describedby={current?.message ? 'confirm-message' : undefined}
      onClose={() => settle(false)} // a native close (repeated Escape) must not strand the pending promise
      onCancel={(e) => {
        e.preventDefault() // Escape: answer "no" through the same path as the button
        settle(false)
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-scrim"
    >
      {current && (
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-start gap-3">
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-full ${danger ? 'bg-danger-soft text-danger' : 'bg-coat-soft text-coat'}`}
            >
              {danger ? <IconAlert size={20} /> : <IconInfo size={20} />}
            </span>
            <div className="min-w-0 pt-1">
              <h2 id="confirm-title" className="text-base font-semibold text-ink">
                {current.title}
              </h2>
              {current.message && (
                <p id="confirm-message" className="mt-1 text-sm text-muted">
                  {current.message}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => settle(false)} data-autofocus={danger || undefined}>
              {current.cancelLabel ?? 'Yo\'q, qaytish'}
            </Button>
            <Button
              variant={danger ? 'destructive' : 'primary'}
              onClick={() => settle(true)}
              data-autofocus={!danger || undefined}
            >
              {current.confirmLabel ?? 'Ha, davom etish'}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  )
}
