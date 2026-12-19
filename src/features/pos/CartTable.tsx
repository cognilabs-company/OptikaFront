import { useAvailability } from '@/api/pos'
import type { Register } from '@/api/types'
import { AmountInput } from '@/components/AmountInput'
import { IconBox, IconMinus, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Card, CardHeader, EmptyState, DeleteButton } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { lineIsValid, useMaxDiscount } from '@/features/pos/cartRules'
import type { CartLine, DiscountBy } from '@/features/pos/cartStore'
import { lineDiscount, lineGross, shownDiscount } from '@/features/pos/discount'
import { normalizeAmount, QTY } from '@/lib/money'
import { formatMoney, formatQty } from '@/lib/format'
import { useUi } from '@/stores/ui'
import { ScrollArea } from '@/components/ScrollArea'

/** Touch-friendly numeric input (h-10 = 40px) sized so the full cart fits at 1366×768 without scrolling. */
const CELL_INPUT =
  'h-10 rounded-md border border-field bg-surface px-1.5 text-right text-sm tabular-nums focus:border-coat focus-visible:outline-offset-0 aria-invalid:border-danger'

const STEP_BTN =
  'inline-flex size-9 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-ink transition-colors hover:border-field hover:bg-paper active:bg-line-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat disabled:cursor-not-allowed disabled:opacity-45'

function stepQty(raw: string, delta: number): string {
  const n = Number(raw.replace(',', '.'))
  const current = Number.isFinite(n) && n > 0 ? n : 1
  const next = Math.max(1, Math.round((current + delta) * 1000) / 1000)
  return String(next)
}

export function CartTable({ register }: { register: Register }) {
  const posMode = useUi((s) => s.posMode)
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
    <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <CardHeader title={`Savat · ${lines.length} xil mahsulot`} icon={<IconBox size={16} />} />
      <ScrollArea className={`${WRAP} relative min-h-0 flex-1 overflow-y-auto rounded-none border-0 shadow-none`}>
        <table className={`${TABLE} min-w-0!`}>
          <caption className="sr-only">Savatdagi mahsulotlar</caption>
          <thead>
            <tr>
              <th scope="col" className={`${TH} px-2!`}>
                Mahsulot
              </th>
              <th scope="col" className={`${TH} px-2! text-right`}>
                Soni
              </th>
              {maxDiscount !== 0 && (
                <>
                  <th scope="col" className={`${TH} px-2! text-right`}>
                    Chegirma
                  </th>
                  <th scope="col" className={`${TH} px-2! text-right`}>
                    %
                  </th>
                </>
              )}
              <th scope="col" className={`${TH} px-2! text-right`}>
                Summa
              </th>
              <th scope="col" className={`${TH} px-2!`}>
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
                  <td className={`${TD} px-2!`}>
                    <div className="font-medium text-ink">{l.variant.name}</div>
                    <div className="text-xs text-muted">
                      {formatMoney(l.variant.price)}
                      {l.variant.combination && ` · ${l.variant.combination}`}
                    </div>
                    {short && <div className="text-xs text-warn">Omborda faqat {formatQty(onHand)} ta bor</div>}
                  </td>
                  <td className={`${TD} ${NUM} px-2!`}>
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        aria-label={`${l.variant.name}: kamaytirish`}
                        disabled={Number(l.qty.replace(',', '.')) <= 1}
                        onClick={() => setQty(l.key, stepQty(l.qty, -1))}
                        className={`${STEP_BTN} touch-manipulation active:scale-95 ${posMode ? 'size-10' : ''}`}
                      >
                        <IconMinus size={15} />
                      </button>
                      <AmountInput
                        aria-label={`${l.variant.name}: soni`}
                        value={l.qty}
                        onChange={(e) => setQty(l.key, e.target.value.replace(',', '.'))}
                        aria-invalid={!QTY.test(l.qty) || Number(l.qty) <= 0 || undefined}
                        className={`${CELL_INPUT} w-14 text-center`}
                      />
                      <button
                        type="button"
                        aria-label={`${l.variant.name}: oshirish`}
                        onClick={() => setQty(l.key, stepQty(l.qty, 1))}
                        className={`${STEP_BTN} touch-manipulation active:scale-95 ${posMode ? 'size-10' : ''}`}
                      >
                        <IconPlus size={15} />
                      </button>
                    </div>
                  </td>
                  {maxDiscount !== 0 && (
                    <>
                      <td className={`${TD} ${NUM} px-2!`}>
                        <DiscountInput
                          line={l}
                          field="amount"
                          label="chegirma summasi"
                          valid={valid}
                          onChange={setDiscount}
                          width="w-22"
                        />
                      </td>
                      <td className={`${TD} ${NUM} px-2!`}>
                        <DiscountInput
                          line={l}
                          field="pct"
                          label="chegirma foizi"
                          valid={valid}
                          onChange={setDiscount}
                          width="w-14"
                        />
                        {maxDiscount !== null && <div className="mt-0.5 text-xs text-muted">≤ {maxDiscount}%</div>}
                      </td>
                    </>
                  )}
                  <td className={`${TD} ${NUM} px-2! whitespace-nowrap`}>
                    {maxDiscount !== 0 ? (
                      <>
                        <DiscountInput
                          line={l}
                          field="final"
                          label="yakuniy summa"
                          valid={valid}
                          onChange={setDiscount}
                          width="w-24 font-semibold"
                        />
                        {lineDiscount(l)?.amount ? (
                          <div className="mt-0.5 text-xs text-muted line-through">{formatMoney(lineGross(l))}</div>
                        ) : null}
                      </>
                    ) : (
                      <span className="inline-block pt-2.5 font-semibold text-ink">
                        {valid ? formatMoney(lineDiscount(l)?.net ?? 0n) : '—'}
                      </span>
                    )}
                  </td>
                  <td className={`${TD} px-2! text-right`}>
                    <DeleteButton
                      onClick={() => remove(l.key)}
                      aria-label={`${l.variant.name}: o'chirish`}
                      className={posMode ? 'size-10!' : 'size-9!'}
                    />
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
    <AmountInput
      aria-label={`${line.variant.name}: ${label}`}
      value={shownDiscount(line, field).replace('.', ',')}
      onChange={(e) => onChange(line.key, field, normalizeAmount(e.target.value))}
      onFocus={(e) => e.target.select()}
      // a field left empty means "no discount": show the computed values again
      onBlur={() => typed && line.discount.trim() === '' && onChange(line.key, 'pct', '0')}
      aria-invalid={(typed && !valid) || undefined}
      className={`${CELL_INPUT} ${width} ${typed ? '' : 'text-muted'}`}
    />
  )
}
