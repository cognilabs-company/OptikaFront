import { useId, useRef, useState } from 'react'

import { useCustomerDebt } from '@/api/pos'
import type { Order, PayMethod } from '@/api/types'
import { AmountInput } from '@/components/AmountInput'
import { IconMinus, IconPlus } from '@/components/icons'
import { Alert, Button, FIELD, LABEL } from '@/components/ui'
import { MethodPicker } from '@/features/pos/MethodPicker'
import { type Drawer, drawerShort, shortNote } from '@/features/pos/drawerCash'
import { useMoneyHotkeys } from '@/features/pos/moneyHotkeys'
import { cashFirst } from '@/features/pos/orderLabels'
import { confirmAction } from '@/lib/confirm'
import { formatMoney, formatQty } from '@/lib/format'
import { QTY, fromMilli, normalizeQty, toMilli, toTiyin } from '@/lib/money'

const REASONS = ["O'lcham mos kelmadi", 'Nuqsoni bor', 'Mijoz fikridan qaytdi', 'Xato urilgan'] as const

const STEP =
  'inline-flex size-10 shrink-0 touch-manipulation items-center justify-center rounded-md border border-line bg-surface text-ink transition-colors hover:border-field hover:bg-paper active:bg-line-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat disabled:cursor-not-allowed disabled:opacity-45'

/**
 * Full or partial return of a paid sale. Each line can give back at most what was sold minus earlier returns.
 * The amount shown is an estimate (line total × share); the server computes the real one, the debt first.
 */
export function RefundForm({
  order,
  methods,
  drawer,
  pending,
  error,
  submitLabel = 'Qaytarish',
  onSubmit,
  onCancel,
}: {
  order: Order
  methods: PayMethod[]
  drawer: Drawer
  pending: boolean
  error: string | null
  submitLabel?: string
  /** `fromSafe`: the cash (tiyin) the cashier was told will come from the safe */
  onSubmit: (
    v: { method_id: string; reason: string; lines: { line_id: string; qty: string }[] },
    fromSafe: bigint,
  ) => void
  onCancel: () => void
}) {
  const id = useId()
  const form = useRef<HTMLFormElement>(null)
  const lines = order.lines.filter((l) => toMilli(l.qty) > toMilli(l.qty_returned))
  const maxOf = (l: Order['lines'][number]) => toMilli(l.qty) - toMilli(l.qty_returned)
  const allQty = () => Object.fromEntries(lines.map((l) => [l.id, normalizeQty(fromMilli(maxOf(l)))]))
  // a single piece left: nothing to choose, it is the one being returned
  const [qty, setQty] = useState<Record<string, string>>(() =>
    lines.length === 1 && lines[0] && maxOf(lines[0]) <= 1000n ? allQty() : {},
  )
  // credit is never a payout method: the server first lowers the customer's debt by itself
  const payout = cashFirst(methods.filter((m) => m.type !== 'credit'))
  const [methodId, setMethodId] = useState(payout[0]?.id ?? '')
  const [reason, setReason] = useState('')
  useMoneyHotkeys(form, (i) => payout[i] && setMethodId(payout[i].id))

  const rows = lines.map((l) => {
    const raw = normalizeQty(qty[l.id] ?? '')
    const max = maxOf(l)
    const ok = raw === '' || (QTY.test(raw) && toMilli(raw) <= max)
    const milli = ok && raw !== '' ? toMilli(raw) : 0n
    const part = milli > 0n ? (toTiyin(l.subtotal) * milli) / toMilli(l.qty) : 0n
    return { l, raw, max, ok, milli, part }
  })
  const chosen = rows.filter((r) => r.milli > 0n)
  const total = chosen.reduce((s, r) => s + r.part, 0n)
  const method = payout.find((m) => m.id === methodId)
  // what the customer still owes is written off first, no cash for that; a debt paid since the sale is given back in money
  const sold = toTiyin(order.due_amount)
  const debt = useCustomerDebt(sold > 0n ? order.customer_id : null).data
  const owes = debt === undefined ? sold : toTiyin(debt.debt)
  const most = owes < sold ? owes : sold
  const toDebt = most <= 0n ? 0n : total < most ? total : most
  const given = total - toDebt // what really leaves the till
  const short = drawerShort(drawer, method, given)
  const everything = rows.every((r) => r.milli === r.max)
  let problem: string | null = null
  if (rows.some((r) => !r.ok)) problem = "Soni noto'g'ri yoki sotilganidan ko'p"
  else if (chosen.length === 0) problem = 'Qaytariladigan tovarni tanlang'
  else if (!methodId) problem = 'Pul qaysi usulda qaytarilishini tanlang'
  else if (!reason.trim()) problem = 'Sababini tanlang yoki yozing'

  const step = (r: (typeof rows)[number], by: bigint) => {
    const next = r.milli + by * 1000n
    const v = next < 0n ? 0n : next > r.max ? r.max : next
    setQty((q) => ({ ...q, [r.l.id]: v === 0n ? '' : normalizeQty(fromMilli(v)) }))
  }

  const asking = useRef(false) // F10 pressed twice must not queue a second question
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (problem || pending || asking.current) return
    asking.current = true
    const ok = await confirmAction({
      title: 'Qaytarish tasdiqlansinmi?',
      message: `${order.number} bo'yicha ~${formatMoney(total)} qaytarilsinmi? ${
        toDebt > 0n ? `Qarzdan ayiriladi: ~${formatMoney(toDebt)}, ${given > 0n ? `mijozga beriladi: ~${formatMoney(given)} (${method?.name ?? ''})` : 'mijozga pul berilmaydi'}.` : `Usul: ${method?.name ?? ''}.`
      }${short > 0n ? ` ${shortNote(drawer, short)}` : ''}`,
      confirmLabel: 'Qaytarish',
      tone: 'danger',
    })
    asking.current = false
    if (!ok) return
    onSubmit(
      {
        method_id: methodId,
        reason: reason.trim(),
        lines: chosen.map((r) => ({ line_id: r.l.id, qty: r.raw })),
      },
      short,
    )
  }

  return (
    <form
      ref={form}
      onSubmit={(e) => void submit(e)}
      noValidate
      className="flex flex-col gap-4"
      aria-label={submitLabel}
    >
      <div className="grid gap-x-6 gap-y-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <section aria-labelledby={`${id}-items`} className="flex min-w-0 flex-col gap-2">
        <div className="flex min-h-8 items-center justify-between gap-2">
          <h3 id={`${id}-items`} className={LABEL}>
            1. Nima qaytariladi
          </h3>
          <Button data-autofocus variant="secondary" size="sm" onClick={() => setQty(everything ? {} : allQty())}>
            {everything ? 'Tozalash' : 'Hammasini qaytarish'}
          </Button>
        </div>
        <ul className="flex flex-col divide-y divide-line-soft rounded-md border border-line">
          {rows.map((r) => (
            <li
              key={r.l.id}
              className={`flex items-center gap-3 px-3 py-2 first:rounded-t-md last:rounded-b-md ${r.milli > 0n ? 'bg-coat-soft/60' : ''}`}
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium text-ink">{r.l.variant_name}</span>
                <span className="block text-xs text-muted tabular-nums">
                  {r.milli > 0n ? `${formatMoney(r.part)} qaytadi` : `${formatQty(fromMilli(r.max))} dona qaytarish mumkin`}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-label={`${r.l.variant_name ?? ''}: kamaytirish`}
                  disabled={r.milli === 0n}
                  onClick={() => step(r, -1n)}
                  className={STEP}
                >
                  <IconMinus size={15} />
                </button>
                <AmountInput
                  aria-label={`${r.l.variant_name ?? ''}: qaytariladigan soni`}
                  aria-invalid={!r.ok || undefined}
                  name={`refund-${r.l.id}`}
                  placeholder="0"
                  value={qty[r.l.id] ?? ''}
                  onChange={(e) => setQty((q) => ({ ...q, [r.l.id]: e.target.value }))}
                  className="h-10 w-12 rounded-md border border-field bg-surface px-1 text-center text-sm font-semibold tabular-nums placeholder:text-muted focus:border-coat focus-visible:outline-offset-0 aria-invalid:border-danger"
                />
                <button
                  type="button"
                  aria-label={`${r.l.variant_name ?? ''}: oshirish`}
                  disabled={r.milli >= r.max}
                  onClick={() => step(r, 1n)}
                  className={STEP}
                >
                  <IconPlus size={15} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex min-w-0 flex-col gap-4">
        <section className="flex flex-col gap-2">
          <h3 className={LABEL}>2. Pul qaysi usulda qaytariladi</h3>
          <MethodPicker label="Pulni qaytarish usuli" methods={payout} value={methodId} onChange={setMethodId} />
          {most > 0n && (
            <p className="text-xs text-muted">Qarzga sotilgan: avval mijozning qarzi kamayadi, ortgani qaytariladi.</p>
          )}
          {short > 0n && <Alert tone="warn">{shortNote(drawer, short)}</Alert>}
        </section>
        <section className="flex flex-col gap-2">
          <label htmlFor={`${id}-r`} className={LABEL}>
            3. Sabab
          </label>
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={reason === r}
                onClick={() => setReason(r)}
                className={`min-h-8 touch-manipulation rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat ${
                  reason === r
                    ? 'border-coat bg-coat-soft text-coat-strong'
                    : 'border-line bg-surface text-ink hover:border-field hover:bg-paper'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <input
            id={`${id}-r`}
            name="refund-reason"
            autoComplete="off"
            placeholder="yoki o'zingiz yozing"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            className={FIELD}
          />
        </section>
      </div>

      </div>

      {/* always in sight: the sum and the button, however long the list is */}
      <div className="sticky bottom-0 z-10 -mx-5 -mb-4 flex flex-col gap-2 border-t border-line-soft bg-surface px-5 py-3">
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-full sm:basis-0">
            <p className="flex items-baseline justify-between gap-2 whitespace-nowrap sm:justify-start">
              <span className="text-sm text-muted">{toDebt > 0n ? 'Mijozga beriladi' : 'Taxminan qaytariladi'}</span>
              <output aria-live="polite" className="text-xl font-semibold text-ink tabular-nums">
                {formatMoney(given)}
              </output>
            </p>
            {toDebt > 0n && (
              <p className="text-sm text-ink tabular-nums">
                Qarzdan ayiriladi: <strong className="font-semibold">{formatMoney(toDebt)}</strong>
              </p>
            )}
            <p id={`${id}-p`} className="min-h-4 text-xs text-muted" aria-live="polite">
              {problem}
            </p>
          </div>
          <Button variant="secondary" size="lg" onClick={onCancel} disabled={pending}>
            Ortga
          </Button>
          <Button
            type="submit"
            variant="destructive"
            size="lg"
            disabled={problem !== null}
            loading={pending}
            aria-describedby={problem ? `${id}-p` : undefined}
            className="flex-1 touch-manipulation sm:flex-none"
          >
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  )
}
