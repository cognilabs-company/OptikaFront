import { useId, useState } from 'react'

import { UncertainResult, errorMessage } from '@/api/errors'
import { useCustomerDebt, usePayDebt } from '@/api/pos'
import type { Customer, Register, Session } from '@/api/types'
import { Alert, Button } from '@/components/ui'
import { MoneyField } from '@/features/pos/MoneyField'
import { cashFirst } from '@/features/pos/orderLabels'
import { formatMoney } from '@/lib/format'
import { fromTiyin, isDecimal, normalizeAmount, toTiyin } from '@/lib/money'

/** The chosen customer's nasiya debt; they can pay it off here, at any till (not tied to one order). */
export function DebtPanel({
  customer,
  register,
  session,
}: {
  customer: Customer
  register: Register
  session: Session
}) {
  const debt = useCustomerDebt(customer.id)
  const [open, setOpen] = useState(false)
  const [paid, setPaid] = useState<string | null>(null)
  if (debt.isError) return <Alert>{errorMessage(debt.error)}</Alert>
  if (!debt.data) return null
  const owed = toTiyin(debt.data.debt)
  if (owed <= 0n && !paid) return null
  return (
    <div className="flex flex-col gap-2 border-t border-line-soft pt-2 text-sm">
      {owed > 0n && (
        <div className="flex items-center justify-between gap-2 tabular-nums">
          <span>
            Nasiya qarzi: <strong className="text-warn">{formatMoney(owed)}</strong>
            {toTiyin(debt.data.credit_limit) > 0n && (
              <span className="text-muted"> (limit {formatMoney(debt.data.credit_limit)})</span>
            )}
          </span>
          {!open && (
            <Button
              variant="secondary"
              className="px-2 py-1"
              onClick={() => {
                setOpen(true)
                setPaid(null)
              }}
            >
              Qarz to'lovi
            </Button>
          )}
        </div>
      )}
      {paid && (
        <p role="status" className="text-ok">
          Qarz to'lovi qabul qilindi: {paid}
        </p>
      )}
      {open && owed > 0n && (
        <DebtPayForm
          owed={owed}
          register={register}
          session={session}
          customerId={customer.id}
          onDone={(amount) => {
            setOpen(false)
            setPaid(formatMoney(amount))
          }}
          onCancel={() => setOpen(false)}
        />
      )}
    </div>
  )
}

function DebtPayForm({
  owed,
  register,
  session,
  customerId,
  onDone,
  onCancel,
}: {
  owed: bigint
  register: Register
  session: Session
  customerId: string
  onDone: (amount: string) => void
  onCancel: () => void
}) {
  const id = useId()
  const pay = usePayDebt(session.id, customerId)
  const methods = cashFirst(register.methods.filter((m) => m.is_active && m.type !== 'credit'))
  const [methodId, setMethodId] = useState(methods[0]?.id ?? '')
  const [amount, setAmount] = useState('')
  // a lost answer that could not be checked: no second submit until the cashier has looked at the debt again
  const uncertain = pay.error instanceof UncertainResult
  const raw = normalizeAmount(amount)
  const value = isDecimal(raw) ? toTiyin(raw) : -1n
  let problem: string | null = null
  if (raw !== '' && value <= 0n) problem = "Summa noto'g'ri kiritilgan"
  else if (value > owed) problem = `Qarz ${formatMoney(owed)}: undan ko'p olib bo'lmaydi`

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (problem || value <= 0n) return
    const sum = fromTiyin(value)
    pay.mutate({ method_id: methodId, amount: sum, owedBefore: owed }, { onSuccess: () => onDone(sum) })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-2" aria-label="Qarz to'lovi">
      <label htmlFor={`${id}-m`} className="font-medium text-ink">
        To'lov usuli
      </label>
      <select
        id={`${id}-m`}
        value={methodId}
        onChange={(e) => setMethodId(e.target.value)}
        className="rounded-md border border-field bg-surface px-3 py-2 text-ink"
      >
        {methods.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <MoneyField
            label="Summa (so'm)"
            name="debt-amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={problem ?? undefined}
          />
        </div>
        <Button variant="secondary" onClick={() => setAmount(fromTiyin(owed))}>
          Hammasi
        </Button>
      </div>
      {pay.error && <Alert>{errorMessage(pay.error)}</Alert>}
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={uncertain || problem !== null || value <= 0n || !methodId}
          loading={pay.isPending}
        >
          Qabul qilish
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={pay.isPending}>
          Bekor
        </Button>
      </div>
    </form>
  )
}
