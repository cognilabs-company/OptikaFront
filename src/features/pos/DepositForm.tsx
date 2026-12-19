import { useId, useState } from 'react'

import type { Order, PayMethod, Register } from '@/api/types'
import { Select } from '@/components/Select'
import { Alert, Button } from '@/components/ui'
import { MoneyField } from '@/features/pos/MoneyField'
import { cashFirst } from '@/features/pos/orderLabels'
import { formatMoney } from '@/lib/format'
import { fromTiyin, isDecimal, normalizeAmount, toInputDecimal, toTiyin } from '@/lib/money'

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
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5 rounded-md bg-paper px-3 py-2.5">
        <div className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
          <span className="text-muted">Buyurtma summasi</span>
          <span className="text-lg font-semibold text-ink">{formatMoney(order.amount_total)}</span>
        </div>
        {toTiyin(order.deposit_total) > 0n && (
          <div className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
            <span className="text-muted">Olingan depozit</span>
            <span className="font-medium text-ink">{formatMoney(order.deposit_total)}</span>
          </div>
        )}
      </div>
      <Select
        label="To'lov usuli"
        value={methodId}
        onChange={setMethodId}
        options={money.map((m) => ({ value: m.id, label: m.name }))}
      />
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
        <Button variant="secondary" className="mb-px" onClick={() => setAmount(toInputDecimal(fromTiyin(min)))}>
          Minimal
        </Button>
      </div>
      <p id={`${id}-p`} className="min-h-5 text-sm text-muted" aria-live="polite">
        {problem}
      </p>
      {error && <Alert>{error}</Alert>}
      <Button
        type="submit"
        disabled={problem !== null}
        loading={pending}
        aria-describedby={problem ? `${id}-p` : undefined}
        size="lg"
        className="w-full"
      >
        {submitLabel}
      </Button>
    </form>
  )
}
