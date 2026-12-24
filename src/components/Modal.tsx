import { type ReactNode, useEffect, useRef } from 'react'

import { IconClose } from '@/components/icons'
import { ScrollArea } from '@/components/ScrollArea'
import { enterTopLayer, leaveTopLayer } from '@/lib/topLayer'

/**
 * A form dialog (create / edit records, a payment, a call result). Native <dialog>: focus trap, Escape and the
 * top layer for free; on phones it becomes a bottom sheet. The parent owns `open`; Escape, the × button and a
 * backdrop click all call `onClose` (the parent may ask first when the form is dirty).
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const restore = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      restore.current = document.activeElement as HTMLElement | null
      d.showModal()
      enterTopLayer(d)
      // first field, not the × button
      d.querySelector<HTMLElement>('[data-autofocus], input:not([type=hidden]), select, textarea, [role=combobox]')?.focus()
    } else if (!open && d.open) {
      leaveTopLayer(d)
      d.close()
      restore.current?.focus?.()
    }
  }, [open])

  useEffect(() => {
    const d = ref.current
    return () => {
      if (d) leaveTopLayer(d) // unmounted while open
    }
  }, [])

  const width = { sm: 'sm:w-[28rem]', md: 'sm:w-[36rem]', lg: 'sm:w-[48rem]', xl: 'sm:w-[64rem]' }[size]
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={() => open && onClose()} // a native close (repeated Escape) must still reach the parent
      onClick={(e) => e.target === e.currentTarget && onClose()} // backdrop
      className={`m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-lg border border-line bg-surface p-0 text-ink shadow-pop backdrop:bg-scrim sm:m-auto sm:max-w-[calc(100vw-2rem)] sm:rounded-lg ${width}`}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col overflow-hidden">
          <header className="flex shrink-0 items-start gap-3 border-b border-line-soft bg-surface px-5 py-3.5">
            <div className="min-w-0 flex-1">
              <h2 id="modal-title" className="text-base font-semibold text-ink">
                {title}
              </h2>
              {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Yopish"
              className="flex size-9 shrink-0 touch-manipulation items-center justify-center rounded-md text-muted transition-colors hover:bg-line-soft hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
            >
              <IconClose size={18} />
            </button>
          </header>
          <ScrollArea className="flex min-h-0 flex-1 flex-col overflow-y-auto" viewportClassName="min-h-0 flex-1 px-5 py-4">
            {children}
          </ScrollArea>
          {footer && (
            <footer className="sticky bottom-0 z-10 flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line-soft bg-surface px-5 py-3">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  )
}
