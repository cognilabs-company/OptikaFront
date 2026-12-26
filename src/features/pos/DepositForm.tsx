import { useId, useRef, useState } from 'react'

import type { Order, PayMethod } from '@/api/types'
import { Alert, Button } from '@/components/ui'
import { MethodPicker } from '@/features/pos/MethodPicker'
import { MoneyField } from '@/features/pos/MoneyField'
import { useMoneyHotkeys } from '@/features/pos/moneyHotkeys'
import { cashFirst } from '@/features/pos/orderLabels'
import { formatMoney } from '@/lib/format'
import { fromTiyin, isDecimal, normalizeAmount, toInputDecimal, toTiyin } from '@/lib/money'

/** Money for a pre-order: a real payment method (never credit), any amount above zero up to what is left. */
export function DepositForm({
  order,
  methods,
  pending,
  error,
  submitLabel,
  onSubmit,
}: {
  order: Order
  methods: PayMethod[]
  pending: boolean
  error: string | null
  submitLabel: string
  onSubmit: (v: { method_id: string; amount: string }) => void
}) {
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const money = cashFirst(methods.filter((m) => m.type !== 'credit'))
  const [methodId, setMethodId] = useState(money[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  const left = toTiyin(order.amount_total) - toTiyin(order.deposit_total)
  const raw = normalizeAmount(amount)
  const value = isDecimal(raw) ? toTiyin(raw) : -1n

  let problem: string | null = null
  if (raw === '') problem = 'Depozit summasini kiriting'
  else if (value <= 0n) problem = "Summa 0 dan katta bo'lishi kerak"
  else if (value > left) problem = `Ko'pi bilan ${formatMoney(left)}`
  else if (!methodId) problem = "To'lov usulini tanlang"

  const pickMethod = (mid: string) => {
    setMethodId(mid)
    document.getElementById(`${id}-amount`)?.focus()
  }
  useMoneyHotkeys(form, (i) => money[i] && pickMethod(money[i].id))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!problem && !pending) onSubmit({ method_id: methodId, amount: fromTiyin(value) })
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-3">
      <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1 rounded-md bg-paper px-3 py-2.5 text-sm tabular-nums">
        <dt className="text-muted">Buyurtma summasi</dt>
        <dd className="text-right font-medium text-ink">{formatMoney(order.amount_total)}</dd>
        {toTiyin(order.deposit_total) > 0n && (
          <>
            <dt className="text-muted">Olingan depozit</dt>
            <dd className="text-right font-medium text-ink">{formatMoney(order.deposit_total)}</dd>
          </>
        )}
        <dt className="text-muted">{problem ? "To'lanishi kerak" : 'Depozitdan keyin qoladi'}</dt>
        <dd className="text-right text-lg font-semibold text-ink">{formatMoney(problem ? left : left - value)}</dd>
      </dl>

      <MethodPicker label="To'lov usullari" methods={money} value={methodId} onChange={pickMethod} />

      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <MoneyField
            id={`${id}-amount`}
            label="Depozit (so'm)"
            name="deposit-amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-describedby={problem ? `${id}-p` : undefined}
          />
        </div>
        {left > 0n && (
          <Button
            variant="secondary"
            className="touch-manipulation"
            onClick={() => setAmount(toInputDecimal(fromTiyin(left)))}
          >
            Hammasi
          </Button>
        )}
      </div>

      {error && <Alert>{error}</Alert>}
      <div className="flex flex-col gap-1.5">
        <p id={`${id}-p`} className="min-h-5 text-sm text-muted" aria-live="polite">
          {problem}
        </p>
        <Button
          type="submit"
          disabled={problem !== null}
          loading={pending}
          aria-describedby={problem ? `${id}-p` : undefined}
          size="lg"
          className="h-13 w-full touch-manipulation text-lg font-semibold active:scale-[0.98]"
        >
          {submitLabel}
          <kbd className="ml-1 hidden rounded-sm border border-on-coat/35 bg-on-coat/15 px-1.5 py-0.5 text-xs leading-none font-medium sm:inline">
            F10
          </kbd>
        </Button>
      </div>
    </form>
  )
}
