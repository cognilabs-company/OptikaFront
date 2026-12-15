import { useId, useState } from 'react'

import type { Order, PayMethod, Register } from '@/api/types'
import { Alert, Button } from '@/components/ui'
import { MoneyField } from '@/features/pos/MoneyField'
import { cashFirst } from '@/features/pos/orderLabels'
import { formatMoney } from '@/lib/format'
import { fromTiyin, isDecimal, normalizeAmount, toTiyin } from '@/lib/money'

/** The first deposit must reach the till's minimum: a percent of the total or a fixed sum, whichever is larger. */
function minimumDeposit(order: Order, register: Register): bigint {
  if (toTiyin(order.deposit_total) > 0n) return 1n
  const total = toTiyin(order.amount_total)
  const pct = toTiyin(register.preorder_min_pct) // percent in hundredths
  const byPct = (total * pct + 5000n) / 10000n
  const floor = toTiyin(register.preorder_min_amount)
  const min = byPct > floor ? byPct : floor
  return min < total ? min : total
}

/** Money for a pre-order: a real payment method (never nasiya), at least the minimum, at most what is left. */
export function DepositForm({
  order,
  register,
  methods,
  pending,
  error,
  submitLabel,
  onSubmit,
}: {
  order: Order
  register: Register
  methods: PayMethod[]
  pending: boolean
  error: string | null
  submitLabel: string
  onSubmit: (v: { method_id: string; amount: string }) => void
}) {
  const id = useId()
  const money = cashFirst(methods.filter((m) => m.type !== 'credit'))
  const [methodId, setMethodId] = useState(money[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  const left = toTiyin(order.amount_total) - toTiyin(order.deposit_total)
  const min = minimumDeposit(order, register)
  const raw = normalizeAmount(amount)
  const value = isDecimal(raw) ? toTiyin(raw) : -1n

  let problem: string | null = null
  if (raw === '') problem = `Kamida ${formatMoney(min)}`
  else if (value <= 0n) problem = "Summa noto'g'ri kiritilgan"
  else if (value < min) problem = `Kamida ${formatMoney(min)} olinishi kerak`
  else if (value > left) problem = `Ko'pi bilan ${formatMoney(left)}`
  else if (!methodId) problem = "To'lov usulini tanlang"

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!problem) onSubmit({ method_id: methodId, amount: fromTiyin(value) })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      <div className="flex justify-between text-sm tabular-nums">
        <span className="text-muted">Buyurtma summasi</span>
        <span>{formatMoney(order.amount_total)}</span>
      </div>
      {toTiyin(order.deposit_total) > 0n && (
        <div className="flex justify-between text-sm tabular-nums">
          <span className="text-muted">Olingan depozit</span>
          <span>{formatMoney(order.deposit_total)}</span>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-m`} className="text-sm font-medium text-ink">
          To'lov usuli
        </label>
        <select
          id={`${id}-m`}
          value={methodId}
          onChange={(e) => setMethodId(e.target.value)}
          className="rounded-md border border-field bg-surface px-3 py-2 text-sm text-ink"
        >
          {money.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <MoneyField
            label="Depozit (so'm)"
            name="deposit-amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-describedby={problem ? `${id}-p` : undefined}
          />
        </div>
        <Button variant="secondary" onClick={() => setAmount(fromTiyin(min))}>
          Minimal
        </Button>
      </div>
      <p id={`${id}-p`} className="text-sm text-muted" aria-live="polite">
        {problem}
      </p>
      {error && <Alert>{error}</Alert>}
      <Button
        type="submit"
        disabled={problem !== null}
        loading={pending}
        aria-describedby={problem ? `${id}-p` : undefined}
        className="py-3 text-base"
      >
        {submitLabel}
      </Button>
    </form>
  )
}
