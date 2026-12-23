import { useRef, useState } from 'react'

import type { Order, PayMethod } from '@/api/types'
import { Alert, Button, LABEL } from '@/components/ui'
import { MethodPicker } from '@/features/pos/MethodPicker'
import { type Drawer, drawerShort, shortNote } from '@/features/pos/drawerCash'
import { useMoneyHotkeys } from '@/features/pos/moneyHotkeys'
import { cashFirst } from '@/features/pos/orderLabels'
import { formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'

/** Cancels a pre-order; a deposit already taken goes back to the customer by the chosen method. */
export function CancelOrderForm({
  order,
  methods,
  drawer,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  order: Order
  methods: PayMethod[]
  drawer: Drawer
  pending: boolean
  error: string | null
  /** `fromSafe`: the cash (tiyin) the cashier was told will come from the safe */
  onSubmit: (methodId: string | undefined, fromSafe: bigint) => void
  onCancel: () => void
}) {
  const form = useRef<HTMLFormElement>(null)
  const payout = cashFirst(methods.filter((m) => m.type !== 'credit'))
  const refund = toTiyin(order.deposit_total) > 0n
  const [methodId, setMethodId] = useState(payout[0]?.id ?? '')
  const blocked = refund && !methodId
  const short = refund ? drawerShort(drawer, payout.find((m) => m.id === methodId), toTiyin(order.deposit_total)) : 0n
  useMoneyHotkeys(form, (i) => refund && payout[i] && setMethodId(payout[i].id))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!blocked && !pending) onSubmit(refund ? methodId : undefined, short)
  }
  return (
    <form ref={form} onSubmit={submit} className="flex flex-col gap-4 text-sm" aria-label="Buyurtmani bekor qilish">
      {refund ? (
        <>
          <div className="flex items-baseline justify-between gap-3 rounded-md bg-paper px-3 py-2.5 tabular-nums">
            <span className="text-muted">Mijozga qaytariladi</span>
            <strong className="text-xl font-semibold text-ink">{formatMoney(order.deposit_total)}</strong>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className={LABEL}>Depozit qaysi usulda qaytariladi</span>
            <MethodPicker label="Qaytarish usuli" methods={payout} value={methodId} onChange={setMethodId} />
          </div>
        </>
      ) : (
        <p>Depozit olinmagan, qaytariladigan pul yo'q.</p>
      )}
      {short > 0n && <Alert tone="warn">{shortNote(drawer, short)}</Alert>}
      <Alert tone="info">Bekor qilingan buyurtmani qayta tiklab bo'lmaydi.</Alert>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <Button variant="secondary" size="lg" onClick={onCancel} disabled={pending}>
          Ortga
        </Button>
        <Button
          type="submit"
          variant="destructive"
          size="lg"
          loading={pending}
          disabled={blocked}
          className="min-w-0 flex-1 touch-manipulation"
        >
          {refund ? 'Bekor qilish va depozitni qaytarish' : 'Buyurtmani bekor qilish'}
        </Button>
      </div>
    </form>
  )
}
