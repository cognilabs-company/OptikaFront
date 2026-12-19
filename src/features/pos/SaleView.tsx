import { useIsMutating } from '@tanstack/react-query'
import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { checkoutKey } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { IconGlasses } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Badge, Button } from '@/components/ui'
import { CartTable } from '@/features/pos/CartTable'
import { useCart } from '@/features/pos/cartStore'
import { Checkout } from '@/features/pos/Checkout'
import { CustomerPicker } from '@/features/pos/CustomerPicker'
import { PrescriptionPanel } from '@/features/pos/PrescriptionPanel'
import { ProductSearch } from '@/features/pos/ProductSearch'

/**
 * Zero-scroll POS layout on desktop/monoblock (lg+):
 * Left: scan/search (fixed) + cart (scrolls only internally when many items).
 * Right: customer + optional prescription modal trigger + checkout summary (always visible, no page scroll).
 */
export function SaleView({ register, session, active }: { register: Register; session: Session; active: boolean }) {
  // while the draft is saved or paid, the cart can't change under it (no paying lines the cashier just edited)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  const [rxOpen, setRxOpen] = useState(false)
  const { doctorId, masterId, examCount } = useCart(
    useShallow((s) => ({
      doctorId: s.doctorId,
      masterId: s.masterId,
      examCount: s.examIds.length,
    })),
  )
  const badges = [
    doctorId ? 'Shifokor' : null,
    masterId ? 'Usta' : null,
    examCount > 0 ? `${examCount} ta retsept` : null,
  ].filter((x): x is string => x !== null)
  const hasRx = badges.length > 0

  return (
    <>
      <div className="grid gap-3 lg:h-full lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <fieldset
          disabled={busy}
          aria-busy={busy || undefined}
          className="flex min-h-0 min-w-0 flex-col gap-3"
        >
          <legend className="sr-only">Savat</legend>
          <div className="shrink-0">
            <ProductSearch register={register} active={active && !busy && !rxOpen} />
          </div>
          <CartTable register={register} />
        </fieldset>
        <aside
          className="flex min-h-0 min-w-0 flex-col gap-3 lg:overflow-y-auto"
          aria-label="Mijoz va to'lov"
        >
          <fieldset disabled={busy} className="min-w-0 shrink-0">
            <legend className="sr-only">Mijoz</legend>
            <CustomerPicker register={register} session={session} />
          </fieldset>
          <button
            type="button"
            disabled={busy}
            onClick={() => setRxOpen(true)}
            className="flex min-h-11 shrink-0 items-center justify-between gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-left text-sm font-medium text-ink shadow-card transition-colors hover:border-field hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat disabled:cursor-not-allowed disabled:opacity-55"
          >
            <span className="flex items-center gap-2">
              <IconGlasses size={18} className="text-coat" />
              <span>Shifokor, usta va retsept</span>
            </span>
            {hasRx ? (
              <Badge tone="coat">{badges.join(' · ')}</Badge>
            ) : (
              <span className="text-xs font-normal text-muted">Ixtiyoriy</span>
            )}
          </button>
          <div className="shrink-0">
            <Checkout register={register} session={session} />
          </div>
        </aside>
      </div>
      <Modal
        open={rxOpen}
        onClose={() => setRxOpen(false)}
        title="Shifokor, usta va retsept (ixtiyoriy)"
        size="lg"
        footer={
          <Button size="lg" onClick={() => setRxOpen(false)}>
            Tayyor
          </Button>
        }
      >
        <PrescriptionPanel register={register} bare />
      </Modal>
    </>
  )
}
