import { useEffect, useId, useState } from 'react'

import type { Order, PayMethod, Register } from '@/api/types'
import { IconCheck } from '@/components/icons'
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

  // Same F1–F4 and F10 shortcuts as PaymentForm for consistent cashier muscle memory.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'F10') {
        if (problem !== null || pending) return
        e.preventDefault()
        onSubmit({ method_id: methodId, amount: fromTiyin(value) })
        return
      }
      const match = /^F([1-4])$/.exec(e.key)
      if (!match) return
      const idx = Number(match[1]) - 1
      const target = money[idx]
      if (!target) return
      e.preventDefault()
      setMethodId(target.id)
      document.getElementById(`${id}-amount`)?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [id, methodId, money, onSubmit, pending, problem, value])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!problem) onSubmit({ method_id: methodId, amount: fromTiyin(value) })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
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

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="To'lov usullari">
        {money.map((m, idx) => {
          const isSelected = methodId === m.id
          return (
            <button
              key={m.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                setMethodId(m.id)
                document.getElementById(`${id}-amount`)?.focus()
              }}
              className={`flex min-h-12 touch-manipulation items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-left text-sm font-medium transition-[transform,background-color,border-color,color] select-none active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat ${
                isSelected
                  ? 'border-coat bg-coat-soft text-coat-strong'
                  : 'border-line bg-surface text-ink hover:border-field hover:bg-paper'
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate">{m.name}</span>
                {idx < 4 && (
                  <kbd
                    className={`hidden rounded-sm border px-1.5 py-0.5 text-xs leading-none font-medium sm:inline ${
                      isSelected
                        ? 'border-coat/35 bg-surface text-coat-strong'
                        : 'border-line bg-paper text-muted'
                    }`}
                  >
                    F{idx + 1}
                  </kbd>
                )}
              </span>
              {isSelected && <IconCheck size={15} className="shrink-0 text-coat" />}
            </button>
          )
        })}
      </div>

      <div className="flex flex-col gap-2">
        <MoneyField
          id={`${id}-amount`}
          label="Depozit (so'm)"
          name="deposit-amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-describedby={problem ? `${id}-p` : undefined}
        />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="h-10 flex-1 touch-manipulation"
            onClick={() => setAmount(toInputDecimal(fromTiyin(min)))}
          >
            Minimal
          </Button>
          {left > min && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-10 flex-1 touch-manipulation"
              onClick={() => setAmount(toInputDecimal(fromTiyin(left)))}
            >
              Hammasi
            </Button>
          )}
        </div>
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
        className="h-14 w-full touch-manipulation text-lg font-semibold active:scale-[0.98]"
      >
        {submitLabel}
        <kbd className="ml-1 hidden rounded-sm border border-on-coat/35 bg-on-coat/15 px-1.5 py-0.5 text-xs leading-none font-medium sm:inline">
          F10
        </kbd>
      </Button>
    </form>
  )
}
