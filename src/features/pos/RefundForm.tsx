import { useId, useState } from 'react'

import type { Order, PayMethod } from '@/api/types'
import { Alert, Button } from '@/components/ui'
import { cashFirst } from '@/features/pos/orderLabels'
import { formatMoney, formatQty } from '@/lib/format'
import { QTY, fromMilli, normalizeQty, toMilli, toTiyin } from '@/lib/money'

/**
 * Full or partial return of a paid sale. Each line can give back at most what was sold minus earlier returns.
 * The amount shown is an estimate (line total × share); the server computes the real one, nasiya debt first.
 */
export function RefundForm({
  order,
  methods,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  order: Order
  methods: PayMethod[]
  pending: boolean
  error: string | null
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

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (problem) return
    if (!window.confirm(`${order.number} bo'yicha ~${formatMoney(total)} qaytarilsinmi?`)) return
    onSubmit({
      method_id: methodId,
      reason: reason.trim(),
      lines: chosen.map((r) => ({ line_id: r.l.id, qty: r.raw })),
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3" aria-label="Qaytarish">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-muted">
            <th className="py-1 font-normal">Tovar</th>
            <th className="py-1 text-right font-normal">Qaytarish mumkin</th>
            <th className="py-1 text-right font-normal">Qaytariladi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.l.id} className="border-t border-line-soft">
              <td className="py-1.5">{r.l.variant_name}</td>
              <td className="py-1.5 text-right tabular-nums">{formatQty(fromMilli(r.max))}</td>
              <td className="py-1.5 text-right">
                <input
                  aria-label={`${r.l.variant_name ?? ''}: qaytariladigan soni`}
                  aria-invalid={!r.ok || undefined}
                  name={`refund-${r.l.id}`}
                  inputMode="decimal"
                  autoComplete="off"
                  value={qty[r.l.id] ?? ''}
                  onChange={(e) => setQty((q) => ({ ...q, [r.l.id]: e.target.value }))}
                  className="w-20 rounded-md border border-field px-2 py-1 text-right aria-invalid:border-danger"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Button variant="secondary" onClick={fillAll} className="self-start">
        Hammasini qaytarish
      </Button>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-m`} className="text-sm font-medium text-ink">
          Pul qaysi usulda qaytariladi
        </label>
        <select
          id={`${id}-m`}
          value={methodId}
          onChange={(e) => setMethodId(e.target.value)}
          className="rounded-md border border-field bg-surface px-3 py-2 text-sm text-ink"
        >
          {payout.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted">Nasiyaga sotilgan bo'lsa, avval mijozning qarzi kamayadi.</p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-r`} className="text-sm font-medium text-ink">
          Sabab
        </label>
        <input
          id={`${id}-r`}
          name="refund-reason"
          autoComplete="off"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          className="rounded-md border border-field px-3 py-2 text-sm"
        />
      </div>
      <div className="flex justify-between text-sm font-semibold tabular-nums">
        <span>Taxminan qaytariladi</span>
        <output aria-live="polite">{formatMoney(total)}</output>
      </div>
      <p id={`${id}-p`} className="text-sm text-muted" aria-live="polite">
        {problem}
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={problem !== null}
          loading={pending}
          aria-describedby={problem ? `${id}-p` : undefined}
        >
          Qaytarish
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={pending}>
          Bekor
        </Button>
      </div>
    </form>
  )
}
