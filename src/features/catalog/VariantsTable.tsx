import { useEffect, useState } from 'react'

import { type ProductFull, type VariantBrief, useUpdateVariant } from '@/api/catalog'
import { errorMessage } from '@/api/errors'
import { AmountInput } from '@/components/AmountInput'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Checkbox } from '@/components/ui'
import { formFail, orNull } from '@/features/customers/formErrors'
import { formatMoney } from '@/lib/format'
import { isDecimal, normalizeAmount, toInputDecimal } from '@/lib/money'
import { toast } from '@/lib/toast'
import { ScrollArea } from '@/components/ScrollArea'

const CELL = 'h-9 w-full min-w-28 rounded-md border border-field bg-surface px-2 text-sm text-ink focus:border-coat aria-invalid:border-danger'

/** Variants of a saved product. Each row is edited and saved on its own (PATCH /catalog/variants/{id}). */
export function VariantsTable({
  product,
  canManage,
  showCost,
}: {
  product: ProductFull
  canManage: boolean
  showCost: boolean
}) {
  const [savedId, setSavedId] = useState<string | null>(null)

  useEffect(() => {
    if (!savedId) return
    const timer = window.setTimeout(() => setSavedId(null), 3000)
    return () => window.clearTimeout(timer)
  }, [savedId])

  if (product.variants.length === 0) return <p className="p-4 text-sm text-muted">Variant yo'q.</p>
  return (
    <ScrollArea className={`${WRAP} rounded-none border-0`}>
      <table className={`${TABLE} min-w-[56rem]`}>
        <thead>
          <tr>
            <th className={TH}>Kombinatsiya</th>
            <th className={TH}>Shtrix-kod</th>
            <th className={TH}>SKU</th>
            <th className={`${TH} ${NUM}`}>Narx farqi</th>
            {showCost && <th className={`${TH} ${NUM}`}>O'rtacha tannarx</th>}
            <th className={TH}>Faol</th>
            {canManage && (
              <th className={TH}>
                <span className="sr-only">Saqlash</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {product.variants.map((v) => (
            <VariantRowEditor
              key={`${v.id}-${v.barcode}-${v.sku}-${v.price_extra}-${v.is_active}`}
              productId={product.id}
              v={v}
              canManage={canManage}
              showCost={showCost}
              justSaved={savedId === v.id}
              onSaved={() => setSavedId(v.id)}
            />
          ))}
        </tbody>
      </table>
    </ScrollArea>
  )
}

function VariantRowEditor({
  productId,
  v,
  canManage,
  showCost,
  justSaved,
  onSaved,
}: {
  productId: string
  v: VariantBrief
  canManage: boolean
  showCost: boolean
  justSaved: boolean
  onSaved: () => void
}) {
  const update = useUpdateVariant(productId)
  const [barcode, setBarcode] = useState(v.barcode ?? '')
  const [sku, setSku] = useState(v.sku ?? '')
  const [extra, setExtra] = useState(toInputDecimal(v.price_extra))
  const [active, setActive] = useState(v.is_active)
  const extraOk = /^-?\d+(\.\d{1,2})?$/.test(normalizeAmount(extra)) && isDecimal(normalizeAmount(extra))
  const dirty = barcode !== (v.barcode ?? '') || sku !== (v.sku ?? '') || extra !== toInputDecimal(v.price_extra) || active !== v.is_active
  const fail = formFail(update.error)
  const name = v.combination || 'Asosiy'

  if (!canManage) {
    return (
      <tr>
        <td className={TD}>{name}</td>
        <td className={TD}>{v.barcode ?? '—'}</td>
        <td className={TD}>{v.sku ?? '—'}</td>
        <td className={`${TD} ${NUM}`}>{formatMoney(v.price_extra)}</td>
        {showCost && <td className={`${TD} ${NUM}`}>{v.avg_cost != null ? formatMoney(v.avg_cost) : '—'}</td>}
        <td className={TD}>{v.is_active ? 'Ha' : "Yo'q"}</td>
      </tr>
    )
  }
  return (
    <>
      <tr>
        <td className={`${TD} font-medium`}>{name}</td>
        <td className={TD}>
          <input aria-label={`${name}: shtrix-kod`} className={CELL} value={barcode} onChange={(e) => setBarcode(e.target.value)} aria-invalid={fail?.fields.barcode ? true : undefined} />
        </td>
        <td className={TD}>
          <input aria-label={`${name}: SKU`} className={CELL} value={sku} onChange={(e) => setSku(e.target.value)} aria-invalid={fail?.fields.sku ? true : undefined} />
        </td>
        <td className={`${TD} ${NUM}`}>
          <AmountInput
            aria-label={`${name}: narx farqi`}
            className={`${CELL} text-right`}
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
            aria-invalid={extraOk ? undefined : true}
          />
        </td>
        {showCost && <td className={`${TD} ${NUM}`}>{v.avg_cost != null ? formatMoney(v.avg_cost) : '—'}</td>}
        <td className={TD}>
          <Checkbox label={<span className="sr-only">{name}: faol</span>} checked={active} onChange={(e) => setActive(e.target.checked)} />
        </td>
        <td className={`${TD} text-right`}>
          <div className="inline-flex items-center justify-end gap-2">
            {justSaved && !dirty && <Badge tone="ok">Saqlandi</Badge>}
            <Button
              size="sm"
              variant="secondary"
              disabled={!dirty || !extraOk}
              loading={update.isPending}
              onClick={() =>
                update.mutate(
                  {
                    id: v.id,
                    body: { barcode: orNull(barcode), sku: orNull(sku), price_extra: normalizeAmount(extra), is_active: active },
                  },
                  {
                    onSuccess: () => {
                      toast.success('Variant saqlandi')
                      onSaved()
                    },
                  },
                )
              }
            >
              Saqlash
            </Button>
          </div>
        </td>
      </tr>
      {update.error && (
        <tr>
          <td colSpan={showCost ? 7 : 6} className="border-b border-line-soft px-3 pb-3">
            <Alert>{fail?.fields.barcode ?? fail?.fields.sku ?? errorMessage(update.error)}</Alert>
          </td>
        </tr>
      )}
    </>
  )
}
