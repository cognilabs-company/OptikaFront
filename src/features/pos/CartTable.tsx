import { useAvailability } from '@/api/pos'
import type { Register } from '@/api/types'
import { IconBox } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Card, CardHeader, EmptyState, DeleteButton } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { lineIsValid, useMaxDiscount } from '@/features/pos/cartRules'
import type { CartLine, DiscountBy } from '@/features/pos/cartStore'
import { lineDiscount, lineGross, shownDiscount } from '@/features/pos/discount'
import { normalizeAmount, QTY } from '@/lib/money'
import { formatMoney, formatQty } from '@/lib/format'
import { ScrollArea } from '@/components/ScrollArea'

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
      <ScrollArea className={`${WRAP} relative flex-1 rounded-none border-0 shadow-none`}>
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
                <>
                  <th scope="col" className={`${TH} text-right`}>
                    Chegirma, so'm
                  </th>
                  <th scope="col" className={`${TH} text-right`}>
                    %
                  </th>
                </>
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
                    <>
                      <td className={`${TD} ${NUM}`}>
                        <DiscountInput
                          line={l}
                          field="amount"
                          label="chegirma summasi"
                          valid={valid}
                          onChange={setDiscount}
                          width="w-24"
                        />
                      </td>
                      <td className={`${TD} ${NUM}`}>
                        <DiscountInput
                          line={l}
                          field="pct"
                          label="chegirma foizi"
                          valid={valid}
                          onChange={setDiscount}
                          width="w-16"
                        />
                        {maxDiscount !== null && <div className="mt-0.5 text-xs text-muted">≤ {maxDiscount}%</div>}
                      </td>
                    </>
                  )}
                  <td className={`${TD} ${NUM} whitespace-nowrap`}>
                    {maxDiscount !== 0 ? (
                      <>
                        <DiscountInput
                          line={l}
                          field="final"
                          label="yakuniy summa"
                          valid={valid}
                          onChange={setDiscount}
                          width="w-28 font-semibold"
                        />
                        {lineDiscount(l)?.amount ? (
                          <div className="mt-0.5 text-xs text-muted line-through">{formatMoney(lineGross(l))}</div>
                        ) : null}
                      </>
                    ) : (
                      <span className="inline-block pt-2 font-semibold text-ink">
                        {valid ? formatMoney(lineDiscount(l)?.net ?? 0n) : '—'}
                      </span>
                    )}
                  </td>
                  <td className={`${TD} text-right`}>
                    <DeleteButton onClick={() => remove(l.key)} aria-label={`${l.variant.name}: o'chirish`} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </ScrollArea>
    </Card>
  )
}

/**
 * One of the three linked discount fields of a line (sum off, %, final sum). The one the cashier types is kept as
 * typed; the other two show what follows from it, so "300 000" in the final sum shows 20 000 and 6,25% at once.
 */
function DiscountInput({
  line,
  field,
  label,
  valid,
  onChange,
  width,
}: {
  line: CartLine
  field: DiscountBy
  label: string
  valid: boolean
  onChange: (key: string, by: DiscountBy, value: string) => void
  width: string
}) {
  const typed = line.discountBy === field
  return (
    <input
      aria-label={`${line.variant.name}: ${label}`}
      value={shownDiscount(line, field).replace('.', ',')}
      inputMode="decimal"
      onChange={(e) => onChange(line.key, field, normalizeAmount(e.target.value))}
      onFocus={(e) => e.target.select()}
      // a field left empty means "no discount": show the computed values again
      onBlur={() => typed && line.discount.trim() === '' && onChange(line.key, 'pct', '0')}
      aria-invalid={(typed && !valid) || undefined}
      className={`${CELL_INPUT} ${width} ${typed ? '' : 'text-muted'}`}
    />
  )
}
