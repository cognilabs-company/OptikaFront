import { useEffect, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useCancelDraft, useHeldOrders } from '@/api/pos'
import type { Order, Register, Session } from '@/api/types'
import { IconClock } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Alert, Badge, Button, DeleteButton, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { useResumeCart } from '@/features/pos/resumeCart'
import { confirmAction } from '@/lib/confirm'
import { formatDateTimeShort, formatMoney, formatQty } from '@/lib/format'
import { sumQtys } from '@/lib/money'

/** Button + modal showing all held carts of the current session. */
export function HeldCartsButton({
  register,
  session,
  onResumed,
  compact = false,
}: {
  register: Register
  session: Session
  onResumed: () => void
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const held = useHeldOrders(session.id)
  const count = held.data?.length ?? 0

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex shrink-0 touch-manipulation items-center gap-1.5 rounded-md border text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat ${
          compact ? 'h-9 px-2.5' : 'h-10 px-3'
        } ${
          count > 0
            ? 'border-warn-line bg-warn-soft text-warn hover:bg-warn-soft/80'
            : 'border-line bg-surface text-muted hover:border-field hover:text-ink'
        }`}
      >
        <IconClock size={15} />
        <span>Kutishda</span>
        {count > 0 && <Badge tone="warn">{count}</Badge>}
      </button>
      {open && (
        <HeldCartsModal
          register={register}
          session={session}
          onClose={() => setOpen(false)}
          onResumed={() => {
            setOpen(false)
            onResumed()
          }}
        />
      )}
    </>
  )
}

function HeldCartsModal({
  register,
  session,
  onClose,
  onResumed,
}: {
  register: Register
  session: Session
  onClose: () => void
  onResumed: () => void
}) {
  const held = useHeldOrders(session.id)
  const { resumeCart, resumingId, error: localError, setError: setLocalError } = useResumeCart(register, session, onResumed)
  const cancel = useCancelDraft(session.id)

  useEffect(() => {
    void held.refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onDelete = async (order: Order) => {
    setLocalError(null)
    const ok = await confirmAction({
      title: 'Kutishdagi savat bekor qilinsinmi?',
      message: `${order.hold_label ? `"${order.hold_label}" (${order.number})` : order.number} butunlay bekor qilinadi.`,
      confirmLabel: 'Ha, bekor qilish',
      tone: 'danger',
    })
    if (!ok) return
    cancel.mutate(order.id, {
      onError: (err) => setLocalError(errorMessage(err)),
    })
  }

  const items = held.data ?? []
  const busy = resumingId !== null || cancel.isPending

  return (
    <Modal open onClose={onClose} size="lg" title={`Kutishdagi savatlar (${items.length})`}>
      <div className="flex flex-col gap-3">
        <Alert tone="info">Tovar band qilinmagan — qoldiq to'lov paytida tekshiriladi.</Alert>
        {localError && <Alert>{localError}</Alert>}
        {held.isError && <ErrorState message={errorMessage(held.error)} onRetry={() => void held.refetch()} />}
        {held.isPending && <SkeletonRows rows={3} />}
        {held.data && items.length === 0 && (
          <EmptyState
            compact
            icon={<IconClock size={20} />}
            title="Kutishdagi savat yo'q"
            hint="Savatni chetga qo'yish uchun sotuv oynasidagi «Kutishga qo'yish» tugmasini bosing."
          />
        )}
        {items.length > 0 && (
          <ul className="flex flex-col divide-y divide-line-soft rounded-lg border border-line bg-surface">
            {items.map((o) => {
              const title = o.hold_label || o.customer_name || o.number
              const qtyText = formatQty(sumQtys(o.lines.map((l) => l.qty)))
              return (
                <li key={o.id} className="flex flex-wrap items-center gap-3 p-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-semibold text-ink">{title}</span>
                      {o.hold_label && o.customer_name && (
                        <span className="text-xs text-muted">· {o.customer_name}</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                      <span className="font-mono">{o.number}</span>
                      {o.held_at && ` · ${formatDateTimeShort(o.held_at)}`}
                      {` · ${o.lines.length} xil (${qtyText} dona)`}
                    </p>
                  </div>
                  <div className="text-right font-semibold text-ink tabular-nums">
                    {formatMoney(o.amount_total)}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      loading={resumingId === o.id}
                      disabled={busy && resumingId !== o.id}
                      onClick={() => void resumeCart(o)}
                    >
                      Davom ettirish
                    </Button>
                    <DeleteButton
                      disabled={busy}
                      onClick={() => void onDelete(o)}
                      aria-label={`${title}: bekor qilish`}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Modal>
  )
}

/** Optional label dialog before parking the current cart on hold. */
export function HoldLabelModal({
  open,
  loading,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean
  loading: boolean
  error: string | null
  onClose: () => void
  onConfirm: (label: string) => void
}) {
  const [label, setLabel] = useState('')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    onConfirm(label.trim())
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title="Savatni kutishga qo'yish"
      footer={
        <>
          <Button variant="secondary" disabled={loading} onClick={onClose}>
            Bekor qilish
          </Button>
          <Button type="submit" form="hold-cart-form" loading={loading}>
            Kutishga qo'yish
          </Button>
        </>
      }
    >
      <form id="hold-cart-form" onSubmit={submit} className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          Savat serverda saqlanadi va boshqa kassada ham ochiladi. Tovar band qilinmaydi.
        </p>
        <TextField
          label="Belgi (ixtiyoriy)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={60}
          placeholder="Masalan: qizil kurtka"
          autoFocus
        />
        {error && <Alert>{error}</Alert>}
      </form>
    </Modal>
  )
}
