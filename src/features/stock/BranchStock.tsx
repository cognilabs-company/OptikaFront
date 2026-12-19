import { useState } from 'react'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useAdjust, useStockByBranch, useStockLocations } from '@/api/stock'
import { IconEdit } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { ScrollArea } from '@/components/ScrollArea'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Button, ErrorState, SkeletonRows, TextAreaField, TextField } from '@/components/ui'
import { formatQty } from '@/lib/format'
import { sumQtys } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

interface AdjustTarget {
  variantId: string
  variantName: string
  branchId: string
  branchName: string
  currentQty: string
}

/**
 * How many are left in each branch (every active branch, also the ones the user does not work in), and how many
 * are on the way there. One variant: a row per branch; several: a row per variant, a column per branch.
 * Users with `stock.adjust` can adjust a branch's stock directly via POST /stock/adjust.
 */
export function BranchStock({ productId, variantId }: { productId?: string; variantId?: string }) {
  const me = useMe().data
  const canAdjust = hasPerm(me, 'stock.adjust')
  const q = useStockByBranch({ productId, variantId })
  const [target, setTarget] = useState<AdjustTarget | null>(null)

  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  if (q.isPending) return <SkeletonRows rows={3} />
  const rows = q.data
  if (rows.length === 0) return <p className="p-4 text-sm text-muted">Variant yo'q</p>

  const branches = [...new Map(rows.map((r) => [r.branch_id, r])).values()]
  const variants = [...new Map(rows.map((r) => [r.variant_id, r])).values()]
  const cell = (vid: string, bid: string) => rows.find((r) => r.variant_id === vid && r.branch_id === bid)
  const incoming = (v: string) =>
    Number(v) ? <span className="block text-xs text-muted">+{formatQty(v)} yo'lda</span> : null
  const zero = (v: string) =>
    Number(v) === 0 ? 'text-muted' : Number(v) < 0 ? 'text-danger' : 'font-semibold text-ink'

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
                {canAdjust && (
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
                  {canAdjust && (
                    <td className={`${TD} text-right`}>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<IconEdit size={14} />}
                        onClick={() =>
                          setTarget({
                            variantId: r.variant_id,
                            variantName: r.variant,
                            branchId: r.branch_id,
                            branchName: r.branch,
                            currentQty: r.on_hand,
                          })
                        }
                      >
                        Tuzatish
                      </Button>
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
                {canAdjust && <td className={TD} />}
              </tr>
            </tfoot>
          </table>
        </ScrollArea>
        {target && <AdjustStockModal key={`${target.variantId}:${target.branchId}`} target={target} onClose={() => setTarget(null)} />}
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
                      {canAdjust ? (
                        <button
                          type="button"
                          onClick={() =>
                            setTarget({
                              variantId: v.variant_id,
                              variantName: v.variant,
                              branchId: b.branch_id,
                              branchName: b.branch,
                              currentQty: qty,
                            })
                          }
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
      {target && <AdjustStockModal key={`${target.variantId}:${target.branchId}`} target={target} onClose={() => setTarget(null)} />}
    </>
  )
}

function AdjustStockModal({ target, onClose }: { target: AdjustTarget; onClose: () => void }) {
  const locations = useStockLocations(target.branchId)
  const adjust = useAdjust()
  const [locationId, setLocationId] = useState('')
  const [newQty, setNewQty] = useState(formatQty(target.currentQty).replace(/\s/g, '').replace(',', '.'))
  const [note, setNote] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const locList = locations.data ?? []
  const chosenLoc = locList.some((l) => l.id === locationId) ? locationId : (locList[0]?.id ?? '')
  const current = Number(target.currentQty)
  const parsed = Number(newQty.replace(',', '.'))
  const validNum = newQty.trim() !== '' && Number.isFinite(parsed) && parsed >= 0
  const delta = validNum ? Math.round((parsed - current) * 1000) / 1000 : 0

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!chosenLoc) return setLocalError("Bu filialda faol ombor lokatsiyasi topilmadi")
    if (!validNum) return setLocalError("0 yoki undan katta son kiriting")
    if (delta === 0) return setLocalError("Yangi qoldiq hozirgisidan farq qilishi kerak")
    if (!note.trim()) return setLocalError("Qoldiqni tuzatish sababini yozing")
    setLocalError(null)
    adjust.mutate(
      {
        location_id: chosenLoc,
        reason: current === 0 && parsed > 0 ? 'opening' : 'correction',
        note: note.trim(),
        lines: [{ variant_id: target.variantId, qty_delta: String(delta) }],
      },
      { onSuccess: onClose },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Qoldiqni tuzatish — ${target.branchName}`}
      description={`${target.variantName} · Hozirgi qoldiq: ${formatQty(target.currentQty)}`}
      size="sm"
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {locations.isError && <Alert>{errorMessage(locations.error)}</Alert>}
        {locList.length > 1 && (
          <Select
            label="Ombor lokatsiyasi"
            value={chosenLoc}
            onChange={setLocationId}
            options={locList.map((l) => ({ value: l.id, label: l.name }))}
          />
        )}
        <TextField
          label="Yangi qoldiq"
          inputMode="decimal"
          value={newQty}
          onChange={(e) => {
            setNewQty(e.target.value.replace(',', '.'))
            setLocalError(null)
          }}
          hint={
            validNum && delta !== 0
              ? `Farq: ${delta > 0 ? '+' : ''}${formatQty(String(delta))} (${delta > 0 ? 'kirim' : 'chiqim'})`
              : undefined
          }
          required
        />
        <TextAreaField
          label="Sabab"
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setLocalError(null)
          }}
          placeholder="Masalan: qayta sanash natijasi"
          required
        />
        {(localError || adjust.error) && <Alert>{localError ?? errorMessage(adjust.error)}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={adjust.isPending} disabled={locations.isPending || !chosenLoc}>
            Saqlash
          </Button>
        </div>
      </form>
    </Modal>
  )
}
