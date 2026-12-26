import { useId, useRef, useState } from 'react'

import { UncertainResult, errorMessage } from '@/api/errors'
import { useCustomerDebt, usePayDebt } from '@/api/pos'
import type { Debt, PayMethod, Register, Session } from '@/api/types'
import { IconCheck, IconWallet } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { ScrollArea } from '@/components/ScrollArea'
import { Alert, Button, SkeletonRows } from '@/components/ui'
import { MethodAmountRow } from '@/features/pos/MethodAmountRow'
import { MethodPicker } from '@/features/pos/MethodPicker'
import { useMoneyHotkeys } from '@/features/pos/moneyHotkeys'
import { cashFirst } from '@/features/pos/orderLabels'
import { formatDateTimeShort, formatMoney } from '@/lib/format'
import { fromTiyin, isDecimal, normalizeAmount, toInputDecimal, toTiyin } from '@/lib/money'

/** Money already taken in this window */
interface Part {
  method: string
  value: bigint
  /** number of the order it was taken for */
  order: string | null
}
/** One thing the customer owes for: an order, or (id null) what belongs to no order */
interface Owing {
  id: string | null
  title: string
  note: string
  left: bigint
}

/** The orders not paid off yet, oldest first, and what is owed beyond them. An older server sends no orders: one sum then. */
function owings(debt: Debt): Owing[] {
  const list: Owing[] = (debt.orders ?? [])
    .filter((o) => toTiyin(o.debt_left) > 0n)
    .map((o) => ({
      id: o.order_id,
      title: o.number,
      note: [o.completed_at && formatDateTimeShort(o.completed_at), o.branch_name].filter(Boolean).join(' · '),
      left: toTiyin(o.debt_left),
    }))
  const rest = toTiyin(debt.debt) - list.reduce((t, o) => t + o.left, 0n)
  if (rest > 0n) list.push({ id: null, title: list.length > 0 ? 'Boshqa qarz' : 'Qarz', note: 'Buyurtmasiz yozilgan', left: rest })
  return list
}
interface Till {
  register: Register
  session: Session
}

/** The chosen customer's debt; they can pay it off here, at any till. */
export function DebtPanel({ customerId, name, register, session }: Till & { customerId: string; name: string }) {
  const debt = useCustomerDebt(customerId)
  const [open, setOpen] = useState(false)
  if (debt.isError) return <Alert>{errorMessage(debt.error)}</Alert>
  if (!debt.data) return null
  const owed = toTiyin(debt.data.debt)
  if (owed <= 0n && !open) return null // paid off: the window still shows what was taken
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border border-warn-line bg-warn-soft p-3 text-sm tabular-nums">
      <span>
        Mijozning qarzi: <strong className="text-warn">{formatMoney(owed)}</strong>
        {toTiyin(debt.data.credit_limit) > 0n && <span className="text-muted"> (limit {formatMoney(debt.data.credit_limit)})</span>}
      </span>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Qarz to'lovi
      </Button>
      <DebtPayModal customer={open ? { id: customerId, name } : null} register={register} session={session} onClose={() => setOpen(false)} />
    </div>
  )
}

/** Taking money for a debt, in a window of its own; `customer` null = closed. */
export function DebtPayModal({
  customer,
  register,
  session,
  onClose,
}: Till & { customer: { id: string; name: string } | null; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={customer !== null} onClose={() => !busy && onClose()} title="Qarz to'lovi" description={customer?.name} size="sm">
      {customer && (
        <DebtPay key={customer.id} customerId={customer.id} register={register} session={session} onBusy={setBusy} onClose={onClose} />
      )}
    </Modal>
  )
}

/** The payment itself: for which order, the methods with their sums, then what was taken and what is left. */
export function DebtPay({
  customerId,
  register,
  session,
  touch = false,
  onBusy,
  onClose,
}: Till & {
  customerId: string
  /** On a phone: larger buttons, and the keyboard comes up only when the sum is touched */
  touch?: boolean
  onBusy?: (busy: boolean) => void
  onClose: () => void
}) {
  const debt = useCustomerDebt(customerId)
  const [taken, setTaken] = useState<Part[]>([])
  const [done, setDone] = useState(false)
  if (debt.isError) return <Alert>{errorMessage(debt.error)}</Alert>
  if (!debt.data) return <SkeletonRows rows={3} />
  const owed = toTiyin(debt.data.debt)
  if (done)
    return (
      <div className="flex flex-col gap-3">
        <div role="status" className="flex flex-col gap-2 rounded-lg border border-ok bg-ok-soft p-4 tabular-nums">
          <p className="flex items-center gap-2 text-base font-semibold text-ok">
            <IconCheck size={20} className="shrink-0" />
            Qarz to'lovi qabul qilindi
          </p>
          <Parts of={taken} />
          <Line label="Qolgan qarz" value={formatMoney(owed > 0n ? owed : 0n)} />
        </div>
        <div className="flex gap-2">
          {owed > 0n && (
            <Button variant="secondary" size="lg" className="flex-1 touch-manipulation" onClick={() => { setTaken([]); setDone(false) }}>
              Yana to'lov
            </Button>
          )}
          <Button size="lg" autoFocus className="flex-1 touch-manipulation" onClick={onClose}>
            Tayyor
          </Button>
        </div>
      </div>
    )
  if (owed <= 0n && taken.length === 0) return <p className="text-sm text-muted">Mijozning qarzi yo'q.</p>
  return (
    <DebtPayForm
      debt={debt.data}
      taken={taken}
      customerId={customerId}
      register={register}
      session={session}
      touch={touch}
      onBusy={onBusy}
      onTaken={(p) => setTaken((was) => [...was, p])}
      onDone={() => setDone(true)}
    />
  )
}

function Parts({ of }: { of: Part[] }) {
  return of.map((p, i) => <Line key={i} label={p.order ? `${p.method} · ${p.order}` : p.method} value={formatMoney(p.value)} />)
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex items-baseline justify-between gap-3 text-sm text-ink">
      <span className="min-w-0 truncate">{label}</span>
      <strong className="shrink-0 font-semibold">{value}</strong>
    </p>
  )
}

/**
 * Methods and sums as in a sale. The server takes one method per payment, so they go one after another: what went
 * through leaves the form at once and is listed as taken, and the first failure stops the rest.
 */
function DebtPayForm({
  debt,
  taken,
  customerId,
  register,
  session,
  touch,
  onBusy,
  onTaken,
  onDone,
}: Till & {
  debt: Debt
  taken: Part[]
  customerId: string
  touch: boolean
  onBusy?: (busy: boolean) => void
  onTaken: (part: Part) => void
  onDone: () => void
}) {
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const pay = usePayDebt(session.id, customerId)
  const all = owings(debt)
  // several: the cashier says which one, nothing is guessed (undefined = not said yet). The picked one paid off at
  // another till meanwhile: asked again, the sums typed for it never slide over to the order that is left
  const [chosen, setChosen] = useState<string | null | undefined>(undefined)
  const target = all.length === 1 && chosen === undefined ? all[0] : all.find((o) => o.id === chosen)
  const owedNow = target?.left ?? 0n
  const methods = cashFirst(register.methods.filter((m) => m.is_active && m.type !== 'credit'))
  // none is picked beforehand: a card payment must not be written down as cash by a missed tap
  const [ids, setIds] = useState<string[]>([])
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [stopped, setStopped] = useState<string | null>(null) // the method that was refused after others went through
  // while the payments go out the debt changes under the form: it keeps counting from where it started
  const running = useRef(false)
  const [start, setStart] = useState<bigint | null>(null)
  const busy = start !== null
  const owed = start ?? owedNow
  // a lost answer that could not be checked: no second submit until the cashier has looked at the debt again
  const uncertain = pay.error instanceof UncertainResult

  const rows = methods
    .filter((m) => ids.includes(m.id))
    .map((m) => {
      const raw = normalizeAmount(amounts[m.id] ?? '')
      const ok = raw === '' || (isDecimal(raw) && toTiyin(raw) >= 0n)
      return { m, ok, value: ok && raw !== '' ? toTiyin(raw) : 0n }
    })
  const total = rows.reduce((t, r) => t + r.value, 0n)
  const left = owed - total

  let problem: string | null = null
  if (!target && !busy) problem = "Qaysi buyurtma uchun to'layotganini tanlang"
  else if (rows.length === 0) problem = `To'lov usulini tanlang${touch ? '' : ' (F1–F4 yoki bosing)'}`
  else if (rows.some((r) => !r.ok)) problem = "Summa noto'g'ri kiritilgan"
  else if (left < 0n) problem = `${target?.id ? `${target.title} qarzi` : 'Qarz'} ${formatMoney(owed)}: undan ko'p olib bo'lmaydi`
  else if (total === 0n) problem = 'Summani kiriting'
  const wrong = rows.some((r) => !r.ok) || (target !== undefined && left < 0n)

  const setAmount = (mid: string, v: string) => setAmounts((a) => ({ ...a, [mid]: v }))
  const restFor = (mid: string) => {
    const rest = owed - rows.reduce((t, r) => (r.m.id === mid ? t : t + r.value), 0n)
    return rest > 0n ? toInputDecimal(fromTiyin(rest)) : ''
  }
  /** Another order: the sums were for the one before, a single picked method takes the new order's debt. */
  const choose = (o: Owing) => {
    if (busy || o.id === target?.id) return
    setChosen(o.id)
    const only = ids.length === 1 ? ids[0] : undefined
    // sums typed before any order was picked are for this one
    if (target || total === 0n) setAmounts(only === undefined ? {} : { [only]: toInputDecimal(fromTiyin(o.left)) })
    setStopped(null)
  }
  /** As in a sale: a method takes what is left; a sum already typed stays, the field is only focused. */
  const pick = (m: PayMethod | undefined) => {
    if (!m || busy) return
    if (!ids.includes(m.id)) setIds([...ids, m.id])
    if ((amounts[m.id] ?? '').trim() === '') setAmount(m.id, restFor(m.id))
    if (!touch) requestAnimationFrame(() => document.getElementById(`${id}-${m.id}`)?.focus())
  }
  const remove = (mid: string) => {
    setIds((was) => was.filter((x) => x !== mid))
    setAmount(mid, '')
  }
  useMoneyHotkeys(form, (i) => pick(methods[i]))

  const send = async ({ id: orderId, title }: Owing) => {
    const parts = rows.filter((r) => r.value > 0n)
    let before = owed
    // a payment for no order is checked against the whole debt, the orders in it included
    const beyond = orderId === null ? toTiyin(debt.debt) - owed : 0n
    let failed: string | null = null
    for (const { m, value } of parts) {
      try {
        await pay.mutateAsync({ method_id: m.id, amount: fromTiyin(value), order_id: orderId, owedBefore: before + beyond })
      } catch {
        failed = m.name // the reason itself comes as a toast
        break
      }
      before -= value
      onTaken({ method: m.name, value, order: orderId === null ? null : title })
      remove(m.id)
    }
    if (failed === null) onDone()
    else setStopped(before < owed ? failed : null)
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (problem || !target || uncertain || running.current) return
    running.current = true
    setStart(owed)
    setStopped(null)
    onBusy?.(true)
    void send(target).finally(() => {
      running.current = false
      setStart(null)
      onBusy?.(false)
    })
  }

  return (
    <form
      ref={form}
      onSubmit={submit}
      noValidate
      aria-label="Qarz to'lovi"
      data-autofocus
      tabIndex={-1}
      className="flex flex-col gap-3 outline-none"
    >
      <dl className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1 rounded-md bg-paper px-3 py-2.5 text-sm tabular-nums">
        <dt className="text-muted">Mijozning qarzi</dt>
        <dd className="text-right text-lg font-semibold text-ink">{formatMoney(debt.debt)}</dd>
        {all.length === 1 && target?.id && (
          <>
            <dt className="text-muted">Buyurtma</dt>
            <dd className="text-right font-medium text-ink">
              {target.title}
              <span className="block text-xs font-normal text-muted">{target.note}</span>
            </dd>
          </>
        )}
      </dl>

      {(all.length > 1 || (!target && !busy)) && (
        <div className="flex flex-col gap-1.5">
          <p id={`${id}-o`} className="text-sm font-medium text-ink">
            Qaysi buyurtma uchun?
          </p>
          <ScrollArea className="max-h-56 overflow-y-auto">
            <div role="group" aria-labelledby={`${id}-o`} className="flex flex-col gap-1.5 p-0.5">
              {all.map((o) => {
                const selected = target !== undefined && target.id === o.id
                return (
                  <button
                    key={o.id ?? 'none'}
                    type="button"
                    aria-pressed={selected}
                    disabled={busy}
                    onClick={() => choose(o)}
                    className={`flex ${touch ? 'min-h-15' : 'min-h-11'} touch-manipulation items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-left text-sm tabular-nums transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat ${
                      selected ? 'border-coat bg-coat-soft text-coat-strong' : 'border-line bg-surface text-ink hover:border-field hover:bg-paper'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{o.title}</span>
                      <span className="block truncate text-xs text-muted">{o.note}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 font-semibold">
                      {formatMoney(o.left)}
                      {selected && <IconCheck size={15} className="text-coat" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </ScrollArea>
        </div>
      )}


      {taken.length > 0 && (
        <div role="status" className="flex flex-col gap-1 rounded-md border border-ok/30 bg-ok-soft px-3 py-2 tabular-nums">
          <p className="text-sm font-semibold text-ok">Qabul qilindi:</p>
          <Parts of={taken} />
        </div>
      )}
      {stopped && !uncertain && (
        <Alert>{stopped} bo'yicha to'lov qabul qilinmadi. Qayta yuboring yoki boshqa usulni tanlang.</Alert>
      )}

      <MethodPicker label="To'lov usullari" methods={methods} value={ids} onChange={(mid) => pick(methods.find((m) => m.id === mid))} touch={touch} />

      {rows.length > 0 && (
        <div className="flex flex-col gap-2">
          {rows.map(({ m, ok }) => (
            <MethodAmountRow
              key={m.id}
              id={`${id}-${m.id}`}
              name={m.name}
              value={amounts[m.id] ?? ''}
              invalid={!ok}
              disabled={busy}
              onChange={(v) => setAmount(m.id, v)}
              onRest={left > 0n ? () => setAmount(m.id, restFor(m.id)) : undefined}
              onRemove={() => remove(m.id)}
            />
          ))}
        </div>
      )}

      {!busy && target && rows.length > 0 && (
        <p className="flex items-baseline justify-between gap-3 text-sm tabular-nums">
          <span className="text-muted">{target.id ? `${target.title}: to'lovdan keyin qoladi` : "To'lovdan keyin qoladi"}</span>
          <strong className={`font-semibold ${left > 0n || wrong ? 'text-warn' : 'text-ok'}`}>{formatMoney(wrong ? owed : left)}</strong>
        </p>
      )}
      {uncertain && <Alert>{errorMessage(pay.error)}</Alert>}
      <div className="flex flex-col gap-1.5">
        {problem && !busy && (
          <p id={`${id}-p`} className={`text-xs ${wrong ? 'text-danger' : 'text-muted'}`} aria-live="polite">
            {problem}
          </p>
        )}
        <Button
          type="submit"
          size="lg"
          icon={<IconWallet size={19} />}
          disabled={!busy && (uncertain || problem !== null)}
          loading={busy}
          aria-describedby={problem ? `${id}-p` : undefined}
          className="h-13 w-full touch-manipulation text-lg font-semibold active:scale-[0.98]"
        >
          {total > 0n && !wrong ? `${formatMoney(total)} qabul qilish` : 'Qabul qilish'}
          <kbd className="ml-1 hidden rounded-sm border border-on-coat/35 bg-on-coat/15 px-1.5 py-0.5 text-xs leading-none font-medium sm:inline">
            F10
          </kbd>
        </Button>
      </div>
    </form>
  )
}
