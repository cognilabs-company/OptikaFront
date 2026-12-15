import { useQueries } from '@tanstack/react-query'
import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useAvailability } from '@/api/pos'
import { lotQuantsQuery, useAdjust, useScrap, useStockLocations } from '@/api/stock'
import type { Branch, Move, Quant, Variant } from '@/api/types'
import { Alert, Button, PageSpinner } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { QTY, addQty, normalizeAmount, normalizeQty } from '@/lib/money'

import { MOVE_TYPE_LABEL } from './labels'
import { LocationSelect } from './LocationSelect'
import { LotNameInput, LotSelect } from './LotSelect'
import { defaultLocationId } from './locations'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatQty } from '@/lib/format'
import { useUnsavedGuard } from '@/lib/unsaved'
import { VariantPicker } from './VariantPicker'

type Mode = 'adjust' | 'scrap'
interface Row {
  variant: Variant
  qty: string
  cost: string
  lotId: string // scrap only: "" = nearest expiry first
  lotName: string // adjust of a lot-tracked product: which lot (existing or new)
  lotExpiry: string
}

const SIGNED_QTY = /^-?\d+(\.\d{1,3})?$/

/** Adjust: signed, non-zero. Scrap: positive. */
function qtyOk(mode: Mode, qty: string): boolean {
  const q = normalizeQty(qty)
  return (mode === 'adjust' ? SIGNED_QTY.test(q) : QTY.test(q)) && Number(q) !== 0
}
const COST = /^\d+(\.\d{1,4})?$/ // the backend keeps cost to 4 places
function costOk(cost: string): boolean {
  const c = normalizeAmount(cost)
  return c === '' || COST.test(c)
}
/** Cost only matters for incoming stock: outgoing lines are valued at the average cost. */
const incoming = (qty: string) => !normalizeQty(qty).startsWith('-')

export function AdjustPage() {
  const { branch } = useCurrentBranch()
  if (!branch) return null
  // a new branch starts a fresh form
  return <AdjustForm key={branch.id} branch={branch} />
}

function AdjustForm({ branch }: { branch: Branch }) {
  const locations = useStockLocations(branch.id)
  const [mode, setMode] = useState<Mode>('adjust')
  const [locChoice, setLocChoice] = useState('')
  const [reason, setReason] = useState<'correction' | 'opening'>('correction')
  const [note, setNote] = useState('')
  const [rows, setRows] = useState<Row[]>([])
  const [done, setDone] = useState<Move[] | null>(null)
  useUnsavedGuard(rows.length > 0)
  const adjust = useAdjust()
  const scrap = useScrap()
  const pending = adjust.isPending || scrap.isPending
  const error = adjust.error ?? scrap.error
  const avail = useAvailability(
    branch.id,
    rows.map((r) => r.variant.id),
  )

  const locs = locations.data ?? []
  const locationId = locs.some((l) => l.id === locChoice) ? locChoice : defaultLocationId(branch, locs)
  // lots of the lot-tracked rows, here (not per cell): choice, validation and payload read the same data
  const lotRows = rows.filter((r) => r.variant.track_lot)
  const lotLists = useQueries({ queries: lotRows.map((r) => lotQuantsQuery(locationId, r.variant.id)) })
  const lotsOf = (variantId: string): Quant[] => lotLists[lotRows.findIndex((r) => r.variant.id === variantId)]?.data ?? []
  /** A chosen lot that is gone (sold out, another location) means FIFO, on screen and in the request. */
  const lotIdOf = (r: Row) => (lotsOf(r.variant.id).some((q) => q.lot_id === r.lotId) ? r.lotId : '')
  const lotError = (r: Row): string | null => {
    if (!r.variant.track_lot || mode !== 'adjust') return null
    const name = r.lotName.trim()
    if (name === '') return 'Partiya nomi kerak'
    if (!incoming(r.qty) && !lotsOf(r.variant.id).some((q) => q.lot === name)) return "Bu joyda bunday partiya yo'q"
    return null
  }
  const valid =
    rows.length > 0 &&
    rows.every(
      (r) =>
        qtyOk(mode, r.qty) &&
        (mode === 'scrap' || !incoming(r.qty) || costOk(r.cost)) &&
        lotError(r) === null,
    ) &&
    Boolean(locationId)

  const add = (v: Variant) => {
    setDone(null)
    setRows((rs) =>
      rs.some((r) => r.variant.id === v.id)
        ? rs.map((r) => (r.variant.id === v.id ? { ...r, qty: addQty(r.qty, 1) ?? r.qty } : r))
        : [...rs, { variant: v, qty: '1', cost: '', lotId: '', lotName: '', lotExpiry: '' }],
    )
  }
  const update = (id: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.variant.id === id ? { ...r, ...patch } : r)))

  const onSuccess = (moves: Move[]) => {
    setDone(moves)
    setRows([])
    setNote('')
  }
  const submit = () => {
    if (!valid) return
    adjust.reset()
    scrap.reset()
    if (mode === 'adjust') {
      adjust.mutate(
        {
          location_id: locationId,
          reason,
          note: note.trim() || null,
          lines: rows.map((r) => ({
            variant_id: r.variant.id,
            qty_delta: normalizeQty(r.qty),
            unit_cost: incoming(r.qty) ? normalizeAmount(r.cost) || null : null,
            lot_name: r.variant.track_lot ? r.lotName.trim() : null,
            lot_expiry: r.variant.track_lot && incoming(r.qty) && r.lotExpiry ? r.lotExpiry : null,
          })),
        },
        { onSuccess },
      )
    } else {
      if (!window.confirm(`${rows.length} ta mahsulot hisobdan chiqarilsinmi (spisanie)?`)) return
      scrap.mutate(
        {
          location_id: locationId,
          note: note.trim() || null,
          lines: rows.map((r) => ({ variant_id: r.variant.id, qty: normalizeQty(r.qty), lot_id: lotIdOf(r) || null })),
        },
        { onSuccess },
      )
    }
  }

  if (locations.isPending) return <PageSpinner />
  if (locations.isError) return <Alert>{errorMessage(locations.error)}</Alert>
  if (locs.length === 0) return <Alert>Bu filialda ombor lokatsiyasi yo'q</Alert>

  return (
    <section aria-label="Kirim va spisanie" className="flex max-w-4xl flex-col gap-4">
      <fieldset className="flex flex-wrap gap-4" disabled={pending}>
        <legend className="sr-only">Amal turi</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="mode" checked={mode === 'adjust'} onChange={() => setMode('adjust')} />
          Kirim / tuzatish
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="radio" name="mode" checked={mode === 'scrap'} onChange={() => setMode('scrap')} />
          Spisanie (hisobdan chiqarish)
        </label>
      </fieldset>

      <div className="flex flex-wrap items-end gap-4">
        <LocationSelect
          id="adjust-location"
          locations={locs}
          value={locationId}
          onChange={(id) => {
            setLocChoice(id)
            setRows((rs) => rs.map((r) => ({ ...r, lotId: '' }))) // lots belong to a location: choose again
          }}
        />
        {mode === 'adjust' && (
          <div className="flex flex-col gap-1">
            <label htmlFor="adjust-reason" className="text-sm font-medium text-ink">
              Sabab
            </label>
            <select
              id="adjust-reason"
              className="rounded-md border border-field px-3 py-2 text-sm bg-surface text-ink"
              value={reason}
              onChange={(e) => setReason(e.target.value as 'correction' | 'opening')}
            >
              <option value="correction">Tuzatish (ortiqcha / kamomad)</option>
              <option value="opening">Boshlang'ich qoldiq</option>
            </select>
          </div>
        )}
      </div>

      <VariantPicker branchId={branch.id} onPick={add} disabled={pending} />

      {rows.length > 0 && (
        <div className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Mahsulot</th>
                <th className={`${TH} ${NUM}`}>Filialda bor</th>
                <th className={TH}>{mode === 'adjust' ? 'Soni (+ kirim, − chiqim)' : 'Chiqariladigan soni'}</th>
                {mode === 'adjust' && <th className={TH}>Tannarx (1 dona, ixtiyoriy)</th>}
                {(mode === 'scrap' || rows.some((r) => r.variant.track_lot)) && <th className={TH}>Partiya</th>}
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const have = avail.data?.[r.variant.id]
                const badQty = r.qty.trim() !== '' && !qtyOk(mode, r.qty)
                const badCost = incoming(r.qty) && !costOk(r.cost)
                return (
                  <tr key={r.variant.id}>
                    <td className={TD}>
                      {r.variant.name}
                      <span className="block text-xs text-muted">{r.variant.barcode ?? ''}</span>
                    </td>
                    <td className={`${TD} ${NUM}`}>{have != null ? formatQty(have) : '—'}</td>
                    <td className={TD}>
                      <input
                        aria-label={`${r.variant.name}: soni`}
                        aria-invalid={badQty || undefined}
                        aria-describedby={badQty ? `qty-err-${r.variant.id}` : undefined}
                        inputMode="decimal"
                        className="w-28 rounded-md border border-field px-2 py-1 aria-invalid:border-danger"
                        value={r.qty}
                        onChange={(e) => update(r.variant.id, { qty: e.target.value })}
                      />
                      {badQty && (
                        <span id={`qty-err-${r.variant.id}`} className="block text-xs text-danger">
                          {mode === 'adjust' ? "Noldan farqli son (masalan 2 yoki -1)" : "Musbat son"}
                        </span>
                      )}
                    </td>
                    {mode === 'adjust' && (
                      <td className={TD}>
                        <input
                          aria-label={`${r.variant.name}: tannarx`}
                          aria-invalid={badCost || undefined}
                          aria-describedby={badCost ? `cost-err-${r.variant.id}` : undefined}
                          inputMode="decimal"
                          placeholder="o'rtacha"
                          disabled={!incoming(r.qty)}
                          className="w-32 rounded-md border border-field px-2 py-1 aria-invalid:border-danger"
                          value={r.cost}
                          onChange={(e) => update(r.variant.id, { cost: e.target.value })}
                        />
                        {badCost && (
                          <span id={`cost-err-${r.variant.id}`} className="block text-xs text-danger">
                            Musbat summa, ko'pi bilan 4 xona kasr
                          </span>
                        )}
                      </td>
                    )}
                    {mode === 'adjust' && rows.some((x) => x.variant.track_lot) && (
                      <td className={TD}>
                        {r.variant.track_lot ? (
                          <LotNameInput
                            lots={lotsOf(r.variant.id)}
                            rowId={r.variant.id}
                            error={lotError(r)}
                            name={r.variant.name}
                            incoming={incoming(r.qty)}
                            lotName={r.lotName}
                            expiry={r.lotExpiry}
                            onChange={(patch) => update(r.variant.id, patch)}
                          />
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                    )}
                    {mode === 'scrap' && (
                      <td className={TD}>
                        <LotSelect
                          lots={lotsOf(r.variant.id)}
                          label={`${r.variant.name}: partiya`}
                          value={lotIdOf(r)}
                          onChange={(lotId) => update(r.variant.id, { lotId })}
                        />
                      </td>
                    )}
                    <td className={TD}>
                      <Button
                        variant="ghost"
                        aria-label={`${r.variant.name}: o'chirish`}
                        onClick={() => setRows((rs) => rs.filter((x) => x.variant.id !== r.variant.id))}
                      >
                        ✕
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="adjust-note" className="text-sm font-medium text-ink">
          Izoh {mode === 'scrap' && '(masalan: singan, muddati o\'tgan)'}
        </label>
        <textarea
          id="adjust-note"
          rows={2}
          className="rounded-md border border-field px-3 py-2 text-sm"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {error && <Alert>{errorMessage(error)}</Alert>}
      {done && (
        <p role="status" className="rounded-md bg-ok-soft px-3 py-2 text-sm text-ok">
          Saqlandi: {done.length} ta harakat ({done.map((m) => `${MOVE_TYPE_LABEL[m.move_type]}: ${m.variant_name} ${formatQty(m.qty)}`).join('; ')})
        </p>
      )}
      <div>
        <Button onClick={submit} disabled={!valid} loading={pending}>
          {mode === 'adjust' ? 'Saqlash' : 'Hisobdan chiqarish'}
        </Button>
      </div>
    </section>
  )
}
