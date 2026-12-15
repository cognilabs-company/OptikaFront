import type { Quant } from '@/api/types'
import { formatDate, formatQty } from '@/lib/format'

/** Which lot to write off. "" = the server picks the nearest expiry first (FIFO). */
export function LotSelect({
  lots,
  label,
  value,
  onChange,
}: {
  lots: Quant[]
  label: string
  value: string
  onChange: (lotId: string) => void
}) {
  if (lots.length === 0) return <span className="text-muted">—</span>
  return (
    <select
      aria-label={label}
      className="max-w-56 rounded-md border border-field bg-surface px-2 py-1 text-sm text-ink"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">Eng yaqin muddatdan (FIFO)</option>
      {lots.map((q) => (
        <option key={q.lot_id} value={q.lot_id ?? ''}>
          {q.lot}
          {q.expiry_date ? `, muddati ${formatDate(q.expiry_date)}` : ''}, bor: {formatQty(q.quantity)}
        </option>
      ))}
    </select>
  )
}

/**
 * The lot of an adjusted lot-tracked product. Incoming stock may start a new lot (then its expiry is asked);
 * outgoing stock must name a lot that is here.
 */
export function LotNameInput({
  lots,
  rowId,
  name,
  incoming,
  lotName,
  expiry,
  error,
  onChange,
}: {
  lots: Quant[]
  rowId: string
  name: string
  incoming: boolean
  lotName: string
  expiry: string
  error: string | null
  onChange: (patch: { lotName?: string; lotExpiry?: string }) => void
}) {
  const listId = `lots-${rowId}`
  const isNew = lotName.trim() !== '' && !lots.some((q) => q.lot === lotName.trim())
  return (
    <div className="flex flex-col gap-1">
      <input
        aria-label={`${name}: partiya`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${listId}-err` : undefined}
        list={listId}
        autoComplete="off"
        spellCheck={false}
        className="w-40 rounded-md border border-field px-2 py-1 aria-invalid:border-danger"
        value={lotName}
        onChange={(e) => onChange({ lotName: e.target.value })}
      />
      <datalist id={listId}>
        {lots.map((q) => (
          <option key={q.lot_id} value={q.lot ?? ''}>
            {q.expiry_date ? `muddati ${formatDate(q.expiry_date)}, ` : ''}bor: {formatQty(q.quantity)}
          </option>
        ))}
      </datalist>
      {error && (
        <span id={`${listId}-err`} className="text-xs text-danger">
          {error}
        </span>
      )}
      {incoming && isNew && (
        <input
          type="date"
          aria-label={`${name}: yaroqlilik muddati`}
          title="Yangi partiyaning yaroqlilik muddati"
          className="w-40 rounded-md border border-field px-2 py-1"
          value={expiry}
          onChange={(e) => onChange({ lotExpiry: e.target.value })}
        />
      )}
    </div>
  )
}
