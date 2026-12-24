import { useState } from 'react'

import { type ProductFull, type VariantBrief, useUpdateVariant } from '@/api/catalog'
import { AmountInput } from '@/components/AmountInput'
import { FieldError } from '@/components/FieldError'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Button, Checkbox } from '@/components/ui'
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
}: {
  productId: string
  v: VariantBrief
  canManage: boolean
  showCost: boolean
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
          <input aria-label={`${name}: shtrix-kod`} className={CELL} value={barcode} onChange={(e) => setBarcode(e.target.value)} aria-invalid={fail?.fields.barcode ? true : undefined} aria-describedby={fail?.fields.barcode ? `barcode-err-${v.id}` : undefined} />
          {fail?.fields.barcode && <FieldError id={`barcode-err-${v.id}`}>{fail.fields.barcode}</FieldError>}
        </td>
        <td className={TD}>
          <input aria-label={`${name}: SKU`} className={CELL} value={sku} onChange={(e) => setSku(e.target.value)} aria-invalid={fail?.fields.sku ? true : undefined} aria-describedby={fail?.fields.sku ? `sku-err-${v.id}` : undefined} />
          {fail?.fields.sku && <FieldError id={`sku-err-${v.id}`}>{fail.fields.sku}</FieldError>}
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
                  onSuccess: () => toast.success('Variant saqlandi'),
                },
              )
            }
          >
            Saqlash
          </Button>
        </td>
      </tr>
    </>
  )
}
