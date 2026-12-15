import { useAvailability } from '@/api/pos'
import type { Register } from '@/api/types'
import { IconBox, IconTrash } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Button, Card, CardHeader, EmptyState } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { lineIsValid, useMaxDiscount } from '@/features/pos/cartRules'
import { lineTotal, QTY } from '@/lib/money'
import { formatMoney, formatQty } from '@/lib/format'

/** Compact numeric input (h-9) for the cart rows. */
const CELL_INPUT =
  'h-9 rounded-md border border-field bg-surface px-2 text-right text-sm tabular-nums focus:border-coat focus-visible:outline-offset-0 aria-invalid:border-danger'

export function CartTable({ register }: { register: Register }) {
  const lines = useCart((s) => s.lines)
  const setQty = useCart((s) => s.setQty)
  const setDiscount = useCart((s) => s.setDiscount)
  const remove = useCart((s) => s.remove)
  const maxDiscount = useMaxDiscount(register)
  const stock = useAvailability(
    register.branch_id,
    lines.map((l) => l.key),
  )

  if (lines.length === 0) {
    return (
      <div className="flex min-h-64 flex-1 flex-col [&>*]:flex-1">
        <EmptyState
          icon={<IconBox size={22} />}
          title="Savat bo'sh"
          hint="Shtrix-kodni skanerlang yoki mahsulot nomini yozing: u shu yerda paydo bo'ladi"
        />
      </div>
    )
  }

  return (
    <Card className="flex flex-1 flex-col">
      <CardHeader title={`Savat · ${lines.length} xil mahsulot`} icon={<IconBox size={16} />} />
      <div className={`${WRAP} relative flex-1 rounded-none border-0`}>
        <table className={`${TABLE} min-w-[34rem]!`}>
          <caption className="sr-only">Savatdagi mahsulotlar</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>
                Mahsulot
              </th>
              <th scope="col" className={`${TH} text-right`}>
                Soni
              </th>
              {maxDiscount !== 0 && (
                <th scope="col" className={`${TH} text-right`}>
                  Chegirma %
                </th>
              )}
              <th scope="col" className={`${TH} text-right`}>
                Summa
              </th>
              <th scope="col" className={TH}>
                <span className="sr-only">Amallar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const valid = lineIsValid(l, maxDiscount)
              const onHand = stock.data?.[l.key]
              const short =
                !register.allow_negative_stock && onHand !== undefined && valid && Number(l.qty) > Number(onHand)
              return (
                <tr key={l.key} className="align-top">
                  <td className={TD}>
                    <div className="font-medium text-ink">{l.variant.name}</div>
                    <div className="text-xs text-muted">
                      {formatMoney(l.variant.price)}
                      {l.variant.combination && ` · ${l.variant.combination}`}
                    </div>
                    {short && <div className="text-xs text-warn">Omborda faqat {formatQty(onHand)} ta bor</div>}
                  </td>
                  <td className={`${TD} ${NUM}`}>
                    <input
                      aria-label={`${l.variant.name}: soni`}
                      value={l.qty}
                      inputMode="decimal"
                      onChange={(e) => setQty(l.key, e.target.value.replace(',', '.'))}
                      aria-invalid={!QTY.test(l.qty) || Number(l.qty) <= 0 || undefined}
                      className={`${CELL_INPUT} w-20`}
                    />
                  </td>
                  {maxDiscount !== 0 && (
                    <td className={`${TD} ${NUM}`}>
                      <input
                        aria-label={`${l.variant.name}: chegirma foizi`}
                        value={l.discountPct}
                        inputMode="decimal"
                        onChange={(e) => setDiscount(l.key, e.target.value.replace(',', '.'))}
                        aria-invalid={!valid || undefined}
                        className={`${CELL_INPUT} w-16`}
                      />
                      {maxDiscount !== null && <div className="mt-0.5 text-xs text-muted">≤ {maxDiscount}%</div>}
                    </td>
                  )}
                  <td className={`${TD} ${NUM} pt-3.5 font-semibold whitespace-nowrap text-ink`}>
                    {valid ? formatMoney(lineTotal(l.variant.price, l.qty, l.discountPct)) : '—'}
                  </td>
                  <td className={`${TD} text-right`}>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="px-2 text-muted hover:text-danger"
                      onClick={() => remove(l.key)}
                      aria-label={`${l.variant.name}: o'chirish`}
                      icon={<IconTrash size={16} />}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
