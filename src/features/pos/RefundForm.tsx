import { useId, useState } from 'react'

import type { Order, PayMethod } from '@/api/types'
import { AmountInput } from '@/components/AmountInput'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Button, FIELD, LABEL } from '@/components/ui'
import { cashFirst } from '@/features/pos/orderLabels'
import { confirmAction } from '@/lib/confirm'
import { formatMoney, formatQty } from '@/lib/format'
import { QTY, fromMilli, normalizeQty, toMilli, toTiyin } from '@/lib/money'
import { ScrollArea } from '@/components/ScrollArea'

/**
 * Full or partial return of a paid sale. Each line can give back at most what was sold minus earlier returns.
 * The amount shown is an estimate (line total × share); the server computes the real one, nasiya debt first.
 */
export function RefundForm({
  order,
  methods,
  pending,
  error,
  submitLabel = 'Qaytarish',
  hint,
  onSubmit,
  onCancel,
}: {
  order: Order
  methods: PayMethod[]
  pending: boolean
  error: string | null
  submitLabel?: string
  hint?: string
  onSubmit: (v: { method_id: string; reason: string; lines: { line_id: string; qty: string }[] }) => void
  onCancel: () => void
}) {
  const id = useId()
  const lines = order.lines.filter((l) => toMilli(l.qty) > toMilli(l.qty_returned))
  const [qty, setQty] = useState<Record<string, string>>({})
  // nasiya is never a payout method: the server first lowers the customer's debt by itself
  const payout = cashFirst(methods.filter((m) => m.type !== 'credit'))
  const [methodId, setMethodId] = useState(payout[0]?.id ?? '')
  const [reason, setReason] = useState('')

  const rows = lines.map((l) => {
    const raw = normalizeQty(qty[l.id] ?? '')
    const max = toMilli(l.qty) - toMilli(l.qty_returned)
    const ok = raw === '' || (QTY.test(raw) && toMilli(raw) <= max)
    const milli = ok && raw !== '' ? toMilli(raw) : 0n
    const part = milli > 0n ? (toTiyin(l.subtotal) * milli) / toMilli(l.qty) : 0n
    return { l, raw, max, ok, milli, part }
  })
  const chosen = rows.filter((r) => r.milli > 0n)
  const total = chosen.reduce((s, r) => s + r.part, 0n)
  let problem: string | null = null
  if (rows.some((r) => !r.ok)) problem = "Soni noto'g'ri yoki sotilganidan ko'p"
  else if (chosen.length === 0) problem = 'Qaytariladigan tovar sonini kiriting'
  else if (!reason.trim()) problem = 'Sababini yozing'

  const fillAll = () => setQty(Object.fromEntries(rows.map((r) => [r.l.id, normalizeQty(fromMilli(r.max))])))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (problem) return
    const ok = await confirmAction({
      title: 'Qaytarish tasdiqlansinmi?',
      message: `${order.number} bo'yicha ~${formatMoney(total)} qaytarilsinmi?`,
      confirmLabel: 'Qaytarish',
      tone: 'danger',
    })
    if (!ok) return
    onSubmit({
      method_id: methodId,
      reason: reason.trim(),
      lines: chosen.map((r) => ({ line_id: r.l.id, qty: r.raw })),
    })
  }

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3" aria-label={submitLabel}>
      {hint && <Alert tone="info">{hint}</Alert>}
      <ScrollArea className={`${WRAP} relative`}>
        <table className={`${TABLE} min-w-88!`}>
          <thead>
            <tr>
              <th className={TH}>Tovar</th>
              <th className={`${TH} text-right`}>Qaytarish mumkin</th>
              <th className={`${TH} text-right`}>Qaytariladi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.l.id}>
                <td className={`${TD} font-medium text-ink`}>{r.l.variant_name}</td>
                <td className={`${TD} ${NUM}`}>{formatQty(fromMilli(r.max))}</td>
                <td className={`${TD} ${NUM}`}>
                  <AmountInput
                    aria-label={`${r.l.variant_name ?? ''}: qaytariladigan soni`}
                    aria-invalid={!r.ok || undefined}
                    name={`refund-${r.l.id}`}
                    value={qty[r.l.id] ?? ''}
                    onChange={(e) => setQty((q) => ({ ...q, [r.l.id]: e.target.value }))}
                    className="h-9 w-24 rounded-md border border-field bg-surface px-2 text-right text-sm tabular-nums focus:border-coat focus-visible:outline-offset-0 aria-invalid:border-danger"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
      <Button variant="secondary" onClick={fillAll} className="self-start">
        Hammasini qaytarish
      </Button>
      <Select
        label="Pul qaysi usulda qaytariladi"
        value={methodId}
        onChange={setMethodId}
        options={payout.map((m) => ({ value: m.id, label: m.name }))}
        hint="Nasiyaga sotilgan bo'lsa, avval mijozning qarzi kamayadi."
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-r`} className={LABEL}>
          Sabab
        </label>
        <input
          id={`${id}-r`}
          name="refund-reason"
          autoComplete="off"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          className={FIELD}
        />
      </div>
      <div className="flex items-baseline justify-between gap-3 rounded-md bg-surface px-3 py-2 font-semibold tabular-nums">
        <span className="text-sm">Taxminan qaytariladi</span>
        <output aria-live="polite" className="text-xl text-ink">
          {formatMoney(total)}
        </output>
      </div>
      <p id={`${id}-p`} className="min-h-5 text-sm text-muted" aria-live="polite">
        {problem}
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="destructive"
          disabled={problem !== null}
          loading={pending}
          aria-describedby={problem ? `${id}-p` : undefined}
        >
          {submitLabel}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={pending}>
          Bekor
        </Button>
      </div>
    </form>
  )
}
