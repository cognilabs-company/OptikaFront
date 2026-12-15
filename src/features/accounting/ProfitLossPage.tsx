import { type PlValues, useProfitLoss } from '@/api/accounting'
import { errorMessage } from '@/api/errors'
import { IconChart } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { BranchFilter, FilterCard, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatMoney, formatPercent } from '@/lib/format'
import { ScrollArea } from '@/components/ScrollArea'

type Item = keyof PlValues

/** Row order of the report; `bold` rows are the sub-totals. Titles of the first lines come from the API sections. */
const ROWS: { key: Item; label?: string; bold?: boolean; pct?: boolean }[] = [
  { key: 'revenue' },
  { key: 'cogs' },
  { key: 'gross_profit', label: 'Yalpi foyda', bold: true },
  { key: 'gross_margin_pct', label: 'Yalpi marja', pct: true },
  { key: 'selling' },
  { key: 'admin' },
  { key: 'commission' },
  { key: 'operating_profit', label: 'Operatsion foyda', bold: true },
  { key: 'other_income' },
  { key: 'other_expense' },
  { key: 'tax' },
  { key: 'unclassified', label: 'Tasniflanmagan' },
  { key: 'net_profit', label: 'Sof foyda', bold: true },
]

export function ProfitLossPage() {
  const [period, setPeriod] = usePeriod()
  const pl = useProfitLoss(period, period.valid)
  const data = pl.data
  const title = (key: string) => data?.sections.find((s) => s.key === key)?.title
  const cols = data ? [...data.branches.map((b) => ({ id: b.branch_id ?? 'company', name: b.branch, v: b })), { id: 'total', name: 'Jami', v: data.total }] : []
  const empty = data && data.branches.length === 0

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
      </FilterCard>
      {pl.isError && <ErrorState message={errorMessage(pl.error)} onRetry={() => void pl.refetch()} />}
      {pl.isPending && period.valid && <SkeletonRows rows={8} />}
      {empty && <EmptyState icon={<IconChart size={22} />} title="Ma'lumot yo'q" hint="Tanlangan davrda daromad va xarajat provodkalari yo'q." />}
      {data && !empty && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Modda</th>
                {cols.map((c) => (
                  <th key={c.id} className={`${TH} ${NUM}`}>{c.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.key} className={r.bold ? 'bg-paper' : undefined}>
                  <td className={`${TD} ${r.bold ? 'font-semibold' : ''}`}>{r.label ?? title(r.key) ?? r.key}</td>
                  {cols.map((c) => {
                    const v = c.v[r.key]
                    return (
                      <td key={c.id} className={`${TD} ${NUM} ${r.bold || c.id === 'total' ? 'font-semibold' : ''}`}>
                        {v === null ? '—' : r.pct ? formatPercent(v) : formatMoney(v)}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </div>
  )
}
