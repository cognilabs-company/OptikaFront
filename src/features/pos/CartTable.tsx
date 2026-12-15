import { useAvailability } from '@/api/pos'
import type { Register } from '@/api/types'
import { Button } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { lineIsValid, useMaxDiscount } from '@/features/pos/cartRules'
import { lineTotal, QTY } from '@/lib/money'
import { formatMoney, formatQty } from '@/lib/format'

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
      <p className="rounded-lg border border-dashed border-field p-6 text-center text-sm text-muted">
        Savat bo'sh
      </p>
    )
  }

  const total = lines.reduce(
    (sum, l) => (lineIsValid(l, maxDiscount) ? sum + lineTotal(l.variant.price, l.qty, l.discountPct) : sum),
    0n,
  )

  return (
    <div className="overflow-x-auto rounded-md border border-line bg-surface">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">Savatdagi mahsulotlar</caption>
        <thead className="bg-paper text-left text-xs text-muted">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Mahsulot
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Soni
            </th>
            {maxDiscount !== 0 && (
              <th scope="col" className="px-3 py-2 font-medium">
                Chegirma %
              </th>
            )}
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Summa
            </th>
            <th scope="col" className="px-3 py-2">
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
              <tr key={l.key} className="border-t border-line-soft align-top">
                <td className="px-3 py-2">
                  <div className="font-medium text-ink">{l.variant.name}</div>
                  <div className="text-xs text-muted">
                    {formatMoney(l.variant.price)}
                    {l.variant.combination && ` · ${l.variant.combination}`}
                  </div>
                  {short && (
                    <div className="text-xs text-warn">Omborda faqat {formatQty(onHand)} ta bor</div>
                  )}
                </td>
                <td className="px-3 py-2">
                  <input
                    aria-label={`${l.variant.name}: soni`}
                    value={l.qty}
                    inputMode="decimal"
                    onChange={(e) => setQty(l.key, e.target.value.replace(',', '.'))}
                    aria-invalid={!QTY.test(l.qty) || Number(l.qty) <= 0 || undefined}
                    className="w-20 rounded border border-field px-2 py-1 aria-invalid:border-danger"
                  />
                </td>
                {maxDiscount !== 0 && (
                  <td className="px-3 py-2">
                    <input
                      aria-label={`${l.variant.name}: chegirma foizi`}
                      value={l.discountPct}
                      inputMode="decimal"
                      onChange={(e) => setDiscount(l.key, e.target.value.replace(',', '.'))}
                      aria-invalid={!valid || undefined}
                      className="w-16 rounded border border-field px-2 py-1 aria-invalid:border-danger"
                    />
                    {maxDiscount !== null && <div className="text-xs text-muted">≤ {maxDiscount}%</div>}
                  </td>
                )}
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  {valid ? formatMoney(lineTotal(l.variant.price, l.qty, l.discountPct)) : '—'}
                </td>
                <td className="px-3 py-2 text-right">
                  <Button variant="ghost" className="px-2 py-1" onClick={() => remove(l.key)} aria-label={`${l.variant.name}: o'chirish`}>
                    ✕
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-line text-lg font-semibold">
            <td className="px-3 py-2" colSpan={maxDiscount !== 0 ? 3 : 2}>
              Jami (taxminiy)
            </td>
            <td className="px-3 py-2 text-right whitespace-nowrap">{formatMoney(total)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
