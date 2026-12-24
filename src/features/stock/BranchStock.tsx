import { useState } from 'react'

import { errorMessage, httpStatus } from '@/api/errors'
import { toastMutationError } from '@/api/mutationErrors'
import { useSetQuantity, useStockByBranch } from '@/api/stock'
import type { Schemas } from '@/api/types'
import { IconEdit } from '@/components/icons'
import { AmountField } from '@/components/AmountInput'
import { Modal } from '@/components/Modal'
import { ScrollArea } from '@/components/ScrollArea'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Button, ErrorState, SkeletonRows, TextAreaField } from '@/components/ui'
import { formatQty } from '@/lib/format'
import { type FieldErrors, showInvalid } from '@/lib/formFeedback'
import { QTY, normalizeQty, sumQtys } from '@/lib/money'
import { toast } from '@/lib/toast'

type BranchStockRow = Schemas['BranchStockOut']

/**
 * How many are left in each branch (every active branch, also the ones the user does not work in), and how many
 * are on the way there. One variant: a row per branch; several: a row per variant, a column per branch.
 * Branches with `can_adjust: true` can update a location/lot count atomically via POST /stock/set-quantity.
 */
export function BranchStock({ productId, variantId }: { productId?: string; variantId?: string }) {
  const q = useStockByBranch({ productId, variantId })
  const [target, setTarget] = useState<BranchStockRow | null>(null)

  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  if (q.isPending) return <SkeletonRows rows={3} />
  const rows = q.data
  if (rows.length === 0) return <p className="p-4 text-sm text-muted">Variant yo'q</p>

  const anyAdjustable = rows.some((r) => r.can_adjust)
  const branches = [...new Map(rows.map((r) => [r.branch_id, r])).values()]
  const variants = [...new Map(rows.map((r) => [r.variant_id, r])).values()]
  const cell = (vid: string, bid: string) => rows.find((r) => r.variant_id === vid && r.branch_id === bid)
  const incoming = (v: string) =>
    Number(v) ? <span className="block text-xs text-muted">+{formatQty(v)} yo'lda</span> : null
  const zero = (v: string) =>
    Number(v) === 0 ? 'text-muted' : Number(v) < 0 ? 'text-danger' : 'font-semibold text-ink'

  const refreshRow = async () => {
    await q.refetch()
  }

  if (variants.length === 1) {
    const total = sumQtys(rows.map((r) => r.on_hand))
    return (
      <>
        <ScrollArea className={`${WRAP} rounded-none border-0 shadow-none`}>
          <table className={`${TABLE} min-w-0!`}>
            <caption className="sr-only">Filiallar bo'yicha qoldiq</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>
                  Filial
                </th>
                <th scope="col" className={`${TH} ${NUM}`}>
                  Qoldiq
                </th>
                <th scope="col" className={`${TH} ${NUM}`}>
                  Yo'lda (kelmoqda)
                </th>
                {anyAdjustable && (
                  <th scope="col" className={`${TH} ${NUM}`}>
                    <span className="sr-only">Amallar</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.branch_id}>
                  <td className={TD}>
                    <span className="font-medium">{r.branch}</span>{' '}
                    <span className="text-xs text-muted">{r.branch_code}</span>
                  </td>
                  <td className={`${TD} ${NUM} ${zero(r.on_hand)}`}>{formatQty(r.on_hand)}</td>
                  <td className={`${TD} ${NUM} text-muted`}>{Number(r.incoming) ? formatQty(r.incoming) : '—'}</td>
                  {anyAdjustable && (
                    <td className={`${TD} text-right`}>
                      {r.can_adjust && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<IconEdit size={14} />}
                          onClick={() => setTarget(r)}
                        >
                          Tuzatish
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className={`${TD} text-left`}>
                  Jami
                </th>
                <td className={`${TD} ${NUM} font-semibold`}>{formatQty(total)}</td>
                <td className={TD} />
                {anyAdjustable && <td className={TD} />}
              </tr>
            </tfoot>
          </table>
        </ScrollArea>
        {target && (
          <SetQuantityModal
            key={`${target.variant_id}:${target.branch_id}`}
            row={rows.find((r) => r.variant_id === target.variant_id && r.branch_id === target.branch_id) ?? target}
            onConflict={() => void refreshRow()}
            onClose={() => setTarget(null)}
          />
        )}
      </>
    )
  }

  return (
    <>
      <ScrollArea className={`${WRAP} rounded-none border-0 shadow-none`}>
        <table className={`${TABLE} min-w-0!`}>
          <caption className="sr-only">Variantlar qoldig'i filiallar bo'yicha</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>
                Variant
              </th>
              {branches.map((b) => (
                <th key={b.branch_id} scope="col" className={`${TH} ${NUM}`}>
                  {b.branch}
                </th>
              ))}
              <th scope="col" className={`${TH} ${NUM}`}>
                Jami
              </th>
            </tr>
          </thead>
          <tbody>
            {variants.map((v) => (
              <tr key={v.variant_id}>
                <th scope="row" className={`${TD} text-left font-medium`}>
                  {v.variant}
                  {v.barcode && <span className="block text-xs font-normal text-muted tabular-nums">{v.barcode}</span>}
                </th>
                {branches.map((b) => {
                  const c = cell(v.variant_id, b.branch_id)
                  const qty = c?.on_hand ?? '0'
                  return (
                    <td key={b.branch_id} className={`${TD} ${NUM} ${zero(qty)}`}>
                      {c?.can_adjust ? (
                        <button
                          type="button"
                          onClick={() => setTarget(c)}
                          title={`${b.branch}: qoldiqni tuzatish`}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-coat-soft hover:text-coat-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
                        >
                          <span>{formatQty(qty)}</span>
                          <IconEdit size={13} className="text-muted" />
                        </button>
                      ) : (
                        formatQty(qty)
                      )}
                      {c && incoming(c.incoming)}
                    </td>
                  )
                })}
                <td className={`${TD} ${NUM} font-semibold`}>
                  {formatQty(sumQtys(rows.filter((r) => r.variant_id === v.variant_id).map((r) => r.on_hand)))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
      {target && (
        <SetQuantityModal
          key={`${target.variant_id}:${target.branch_id}`}
          row={rows.find((r) => r.variant_id === target.variant_id && r.branch_id === target.branch_id) ?? target}
          onConflict={() => void refreshRow()}
          onClose={() => setTarget(null)}
        />
      )}
    </>
  )
}

function SetQuantityModal({
  row,
  onConflict,
  onClose,
}: {
  row: BranchStockRow
  onConflict: () => void
  onClose: () => void
}) {
  const setQty = useSetQuantity()
  const locations = row.locations
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '')
  const selectedLoc = locations.find((l) => l.id === locationId) ?? locations[0]
  const lots = selectedLoc?.lots ?? []
  const [lotId, setLotId] = useState(lots[0]?.lot_id ?? '')
  const selectedLot = lots.find((l) => l.lot_id === lotId) ?? lots[0]

  // expected_qty MUST match the selected location (or lot), never the branch total
  const expectedQty = selectedLot ? selectedLot.on_hand : (selectedLoc?.on_hand ?? '0')
  const [counted, setCounted] = useState(formatQty(expectedQty).replace(/\s/g, '').replace(',', '.'))
  const [note, setNote] = useState('')
  const [local, setLocal] = useState<FieldErrors>({})
  const [conflictMsg, setConflictMsg] = useState<string | null>(null)

  const handleLocationChange = (nextLocId: string) => {
    setLocationId(nextLocId)
    const loc = locations.find((l) => l.id === nextLocId)
    const firstLot = loc?.lots[0]
    setLotId(firstLot?.lot_id ?? '')
    const base = firstLot ? firstLot.on_hand : (loc?.on_hand ?? '0')
    setCounted(formatQty(base).replace(/\s/g, '').replace(',', '.'))
    setLocal({})
    setConflictMsg(null)
  }

  const handleLotChange = (nextLotId: string) => {
    setLotId(nextLotId)
    const lot = lots.find((l) => l.lot_id === nextLotId)
    if (lot) setCounted(formatQty(lot.on_hand).replace(/\s/g, '').replace(',', '.'))
    setLocal({})
    setConflictMsg(null)
  }

  const current = Number(expectedQty)
  const normalizedQty = normalizeQty(counted)
  const validNum = QTY.test(normalizedQty)
  const parsed = validNum ? Number(normalizedQty) : 0
  const delta = validNum ? Math.round((parsed - current) * 1000) / 1000 : 0

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedLoc) return toast.error('Bu filialda faol ombor lokatsiyasi topilmadi')
    const errs: FieldErrors = {}
    if (!validNum) errs.counted = '0 yoki undan katta son kiriting'
    else if (delta === 0) errs.counted = 'Yangi qoldiq hozirgisidan farq qilishi kerak'
    if (note.trim().length < 3) errs.note = 'Sababni kiriting (kamida 3 ta belgi)'
    setLocal(errs)
    if (showInvalid(errs)) return
    setConflictMsg(null)
    setQty.mutate(
      {
        variant_id: row.variant_id,
        location_id: selectedLoc.id,
        counted_qty: normalizedQty,
        expected_qty: expectedQty,
        lot_id: selectedLot?.lot_id ?? null,
        note: note.trim(),
      },
      {
        onSuccess: onClose,
        onError: (err) => {
          if (httpStatus(err) === 409) {
            setConflictMsg(`${errorMessage(err)}. Qoldiq yangilandi — yangi sonni tekshirib qayta kiriting.`)
            onConflict()
          } else toastMutationError(err)
        },
      },
    )
  }

  const canSubmit = Boolean(selectedLoc) && validNum && note.trim().length > 0

  return (
    <Modal
      open
      onClose={onClose}
      title={`Qoldiqni tuzatish — ${row.branch}`}
      description={`${row.variant} · Hozirgi qoldiq: ${formatQty(expectedQty)}`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={setQty.isPending}>
            Bekor qilish
          </Button>
          <Button type="submit" form="adjust-branch-stock-form" loading={setQty.isPending} disabled={!canSubmit}>
            Saqlash
          </Button>
        </>
      }
    >
      <form id="adjust-branch-stock-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {locations.length > 1 && (
          <Select
            label="Ombor lokatsiyasi"
            value={selectedLoc?.id ?? ''}
            onChange={handleLocationChange}
            options={locations.map((l) => ({
              value: l.id,
              label: `${l.name} (${formatQty(l.on_hand)})`,
            }))}
          />
        )}
        {lots.length > 0 && (
          <Select
            label="Partiya"
            value={selectedLot?.lot_id ?? ''}
            onChange={handleLotChange}
            options={lots.map((l) => ({
              value: l.lot_id,
              label: `${l.name} (${formatQty(l.on_hand)})`,
            }))}
          />
        )}
        <AmountField
          label="Yangi (sanalgan) qoldiq"
          value={counted}
          onChange={(e) => {
            setCounted(e.target.value.replace(',', '.'))
            setLocal({})
          }}
          hint={
            validNum && delta !== 0
              ? `Farq: ${delta > 0 ? '+' : ''}${formatQty(String(delta))} (${delta > 0 ? 'kirim' : 'chiqim'})`
              : undefined
          }
          error={local.counted}
          required
        />
        <TextAreaField
          label="Sabab"
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setLocal({})
          }}
          error={local.note}
          placeholder="Masalan: qayta sanash natijasi"
          required
        />
        {conflictMsg && <Alert tone="warn">{conflictMsg}</Alert>}
      </form>
    </Modal>
  )
}
