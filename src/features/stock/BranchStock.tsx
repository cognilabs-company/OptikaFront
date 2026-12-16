import { errorMessage } from '@/api/errors'
import { useStockByBranch } from '@/api/stock'
import { ScrollArea } from '@/components/ScrollArea'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { ErrorState, SkeletonRows } from '@/components/ui'
import { formatQty } from '@/lib/format'
import { sumQtys } from '@/lib/money'

/**
 * How many are left in each branch (every active branch, also the ones the user does not work in), and how many
 * are on the way there. One variant: a row per branch; several: a row per variant, a column per branch.
 */
export function BranchStock({ productId, variantId }: { productId?: string; variantId?: string }) {
  const q = useStockByBranch({ productId, variantId })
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
            </tr>
          </tfoot>
        </table>
      </ScrollArea>
    )
  }

  return (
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
                return (
                  <td key={b.branch_id} className={`${TD} ${NUM} ${zero(c?.on_hand ?? '0')}`}>
                    {formatQty(c?.on_hand ?? '0')}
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
  )
}
