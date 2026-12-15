import { useQueries } from '@tanstack/react-query'
import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useAvailability } from '@/api/pos'
import { lotQuantsQuery, useAdjust, useScrap, useStockLocations } from '@/api/stock'
import type { Branch, Move, Quant, Variant } from '@/api/types'
import { IconBox, IconTrash } from '@/components/icons'
import { Select } from '@/components/Select'
import { Alert, Button, Card, EmptyState, ErrorState, FIELD, LABEL, PageSpinner } from '@/components/ui'
import { confirmAction } from '@/lib/confirm'
import { useCurrentBranch } from '@/lib/currentBranch'
import { QTY, addQty, normalizeAmount, normalizeQty } from '@/lib/money'

import { MOVE_TYPE_LABEL } from './labels'
import { LocationSelect } from './LocationSelect'
import { LotNameInput, LotSelect } from './LotSelect'
import { defaultLocationId } from './locations'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { formatQty } from '@/lib/format'
import { useUnsavedGuard } from '@/lib/unsaved'
import { CELL_INPUT, ProductCell } from './styles'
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
  const submit = async () => {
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
      const ok = await confirmAction({
        title: 'Hisobdan chiqarilsinmi?',
        message: `${rows.length} ta mahsulot hisobdan chiqarilsinmi (spisanie)?`,
        confirmLabel: 'Hisobdan chiqarish',
        tone: 'danger',
      })
      if (!ok) return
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
  if (locations.isError) return <ErrorState message={errorMessage(locations.error)} onRetry={() => void locations.refetch()} />
  if (locs.length === 0)
    return (
      <EmptyState icon={<IconBox size={22} />} title="Bu filialda ombor lokatsiyasi yo'q" hint="Avval lokatsiya qo'shing." />
    )

  const modeLabel = (m: Mode, text: string) => (
    <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-line px-3 text-sm text-ink has-[:checked]:border-coat has-[:checked]:bg-coat-soft has-[:checked]:font-medium has-[:checked]:text-coat-strong">
      <input type="radio" name="mode" className="size-4 accent-coat" checked={mode === m} onChange={() => setMode(m)} />
      {text}
    </label>
  )

  return (
    <section aria-label="Kirim va spisanie" className="flex max-w-5xl flex-col gap-4">
      <Card as="div" className="flex flex-col gap-4 p-4">
        <fieldset className="flex flex-wrap gap-2" disabled={pending}>
          <legend className="sr-only">Amal turi</legend>
          {modeLabel('adjust', 'Kirim / tuzatish')}
          {modeLabel('scrap', 'Spisanie (hisobdan chiqarish)')}
        </fieldset>

        <div className="flex flex-wrap items-end gap-3">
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
            <Select
              id="adjust-reason"
              label="Sabab"
              className="w-full sm:w-72"
              value={reason}
              onChange={(v) => setReason(v as 'correction' | 'opening')}
              options={[
                { value: 'correction', label: 'Tuzatish (ortiqcha / kamomad)' },
                { value: 'opening', label: "Boshlang'ich qoldiq" },
              ]}
            />
          )}
        </div>

        <VariantPicker branchId={branch.id} onPick={add} disabled={pending} />
      </Card>

      {rows.length === 0 && (
        <EmptyState
          compact
          icon={<IconBox size={22} />}
          title="Mahsulot qo'shilmagan"
          hint="Shtrix-kodni skanerlang yoki mahsulot nomini yozing."
        />
      )}
      {rows.length > 0 && (
        <div className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Mahsulot</th>
                <th className={`${TH} ${NUM}`}>Filialda bor</th>
                <th className={`${TH} ${NUM}`}>{mode === 'adjust' ? 'Soni (+ kirim, − chiqim)' : 'Chiqariladigan soni'}</th>
                {mode === 'adjust' && <th className={`${TH} ${NUM}`}>Tannarx (1 dona, ixtiyoriy)</th>}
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
                      <ProductCell name={r.variant.name} sub={r.variant.barcode} />
                    </td>
                    <td className={`${TD} ${NUM}`}>{have != null ? formatQty(have) : '—'}</td>
                    <td className={`${TD} ${NUM}`}>
                      <input
                        aria-label={`${r.variant.name}: soni`}
                        aria-invalid={badQty || undefined}
                        aria-describedby={badQty ? `qty-err-${r.variant.id}` : undefined}
                        inputMode="decimal"
                        className={`${CELL_INPUT} w-28`}
                        value={r.qty}
                        onChange={(e) => update(r.variant.id, { qty: e.target.value })}
                      />
                      {badQty && (
                        <span id={`qty-err-${r.variant.id}`} className="block text-right text-xs text-danger">
                          {mode === 'adjust' ? "Noldan farqli son (masalan 2 yoki -1)" : "Musbat son"}
                        </span>
                      )}
                    </td>
                    {mode === 'adjust' && (
                      <td className={`${TD} ${NUM}`}>
                        <input
                          aria-label={`${r.variant.name}: tannarx`}
                          aria-invalid={badCost || undefined}
                          aria-describedby={badCost ? `cost-err-${r.variant.id}` : undefined}
                          inputMode="decimal"
                          placeholder="o'rtacha"
                          disabled={!incoming(r.qty)}
                          className={`${CELL_INPUT} w-36`}
                          value={r.cost}
                          onChange={(e) => update(r.variant.id, { cost: e.target.value })}
                        />
                        {badCost && (
                          <span id={`cost-err-${r.variant.id}`} className="block text-right text-xs text-danger">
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
                    <td className={`${TD} text-right`}>
                      <Button
                        variant="ghost"
                        icon={<IconTrash size={16} />}
                        aria-label={`${r.variant.name}: o'chirish`}
                        disabled={pending}
                        onClick={() => setRows((rs) => rs.filter((x) => x.variant.id !== r.variant.id))}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <Card as="div" className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="adjust-note" className={LABEL}>
            Izoh {mode === 'scrap' && "(masalan: singan, muddati o'tgan)"}
          </label>
          <textarea
            id="adjust-note"
            rows={2}
            className={`${FIELD} h-auto py-2`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        {error && <Alert>{errorMessage(error)}</Alert>}
        {done && (
          <Alert tone="ok">
            Saqlandi: {done.length} ta harakat (
            {done.map((m) => `${MOVE_TYPE_LABEL[m.move_type]}: ${m.variant_name} ${formatQty(m.qty)}`).join('; ')})
          </Alert>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant={mode === 'scrap' ? 'destructive' : 'primary'}
            onClick={() => void submit()}
            disabled={!valid}
            loading={pending}
          >
            {mode === 'adjust' ? 'Saqlash' : 'Hisobdan chiqarish'}
          </Button>
          {rows.length > 0 && (
            <span className="text-sm text-muted">Qatorlar: {rows.length}</span>
          )}
        </div>
      </Card>
    </section>
  )
}
