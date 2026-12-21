import { useEffect, useState } from 'react'

import { api } from '@/api/client'
import { errorMessage, httpStatus } from '@/api/errors'
import { useCancelDraft, useHeldOrders, useResumeOrder } from '@/api/pos'
import type { Customer, Order, Register, Session, Variant } from '@/api/types'
import { IconClock } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Alert, Badge, Button, DeleteButton, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { cartSignature, type CartLine, useCart } from '@/features/pos/cartStore'
import { confirmAction } from '@/lib/confirm'
import { formatDateTimeShort, formatMoney, formatQty } from '@/lib/format'
import { fromTiyin, lineTotal, normalizeAmount, sumQtys, toInputDecimal, toTiyin } from '@/lib/money'
import { toast } from '@/lib/toast'

/** Fetches a single variant with branch pricing & image (404 returns null so resume still succeeds). */
async function fetchVariant(variantId: string, branchId: string): Promise<Variant | null> {
  try {
    return (await api.get<Variant>(`/catalog/variants/${variantId}`, { params: { branch_id: branchId } })).data
  } catch (err) {
    if (httpStatus(err) === 404) return null
    throw err
  }
}

/**
 * Rebuilds cart lines and metadata from a resumed server order (merging duplicate variant rows and preserving exact
 * tiyin discounts via `discountBy: 'final'`).
 */
async function buildResumedCart(order: Order, branchId: string) {
  const uniqueVids = [...new Set(order.lines.map((l) => l.variant_id))]
  const [variantsList, customer] = await Promise.all([
    Promise.all(uniqueVids.map((vid) => fetchVariant(vid, branchId))),
    order.customer_id
      ? api
          .get<Customer>(`/customers/${order.customer_id}`)
          .then((r) => r.data)
          .catch(() => null)
      : Promise.resolve(null),
  ])
  const variantsById = new Map<string, Variant>()
  for (const v of variantsList) if (v) variantsById.set(v.id, v)

  const qtyByVid = new Map<string, string[]>()
  const subtotalByVid = new Map<string, bigint>()
  const firstLineByVid = new Map<string, Order['lines'][number]>()
  for (const l of order.lines) {
    if (!firstLineByVid.has(l.variant_id)) firstLineByVid.set(l.variant_id, l)
    const qtys = qtyByVid.get(l.variant_id) ?? []
    qtys.push(normalizeAmount(toInputDecimal(l.qty, '1')))
    qtyByVid.set(l.variant_id, qtys)
    subtotalByVid.set(l.variant_id, (subtotalByVid.get(l.variant_id) ?? 0n) + toTiyin(l.subtotal))
  }

  const lines: CartLine[] = []
  for (const [vid, line] of firstLineByVid.entries()) {
    const v = variantsById.get(vid)
    const price = normalizeAmount(toInputDecimal(v?.price ?? line.list_price, '0'))
    const qty = sumQtys(qtyByVid.get(vid) ?? ['1'])
    const subtotalTiyin = subtotalByVid.get(vid) ?? 0n
    let grossTiyin: bigint
    try {
      grossTiyin = lineTotal(price, qty, '0')
    } catch {
      grossTiyin = subtotalTiyin
    }
    const discounted = subtotalTiyin < grossTiyin
    lines.push({
      key: vid,
      variant: {
        id: vid,
        name: v?.name ?? line.variant_name ?? 'Mahsulot',
        combination: v?.combination ?? '',
        barcode: v?.barcode ?? null,
        price,
        uom: v?.uom ?? null,
        thumb_url: v?.thumb_url ?? null,
      },
      qty,
      discountBy: discounted ? 'final' : 'pct',
      discount: discounted ? fromTiyin(subtotalTiyin) : '0',
    })
  }

  const meta = {
    customer,
    sellerId: order.seller_id,
    doctorId: order.doctor_id,
    masterId: order.master_id,
    diagnosis: order.diagnosis_type,
    examIds: (order.exams ?? []).map((e) => e.id),
    note: order.note ?? '',
    expectedDate: order.expected_date ?? '',
  }
  const customerMissing = Boolean(order.customer_id && !customer)
  return { lines, meta, signature: cartSignature({ lines, ...meta }), customerMissing }
}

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
  const resume = useResumeOrder(session.id)
  const cancel = useCancelDraft(session.id)
  const restoreCart = useCart((s) => s.restoreCart)
  const [resumingId, setResumingId] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    void held.refetch()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onResume = async (order: Order) => {
    setLocalError(null)
    if (useCart.getState().lines.length > 0) {
      const ok = await confirmAction({
        title: 'Joriy savat almashtirilsinmi?',
        message: "Joriy savatda to'lanmagan mahsulotlar bor. Davom etsangiz ular o'rniga kutishdagi savat ochiladi.",
        confirmLabel: 'Almashtirish',
        tone: 'danger',
      })
      if (!ok) return
    }
    setResumingId(order.id)
    try {
      const resumed = await resume.mutateAsync(order.id)
      const built = await buildResumedCart(resumed, register.branch_id)
      restoreCart(built.lines, built.meta, resumed, built.signature)
      if (built.customerMissing) {
        toast.warning("Mijozni yuklab bo'lmadi — qayta tanlang")
      } else {
        toast.success(`Savat davom ettirildi: ${resumed.number}`)
      }
      onResumed()
    } catch (err) {
      setLocalError(
        httpStatus(err) === 409
          ? "Bu savatni boshqa kassir olib bo'lgan."
          : errorMessage(err),
      )
      void held.refetch()
    } finally {
      setResumingId(null)
    }
  }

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
                      onClick={() => void onResume(o)}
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
