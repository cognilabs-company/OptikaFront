import { errorMessage } from '@/api/errors'
import { usePosOverview } from '@/api/sales'
import type { OverviewPeriod } from '@/api/types'
import { IconChart, IconCoins, IconReceipt, IconWallet } from '@/components/icons'
import { ScrollArea } from '@/components/ScrollArea'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Card, CardHeader, ErrorState, SkeletonRows } from '@/components/ui'
import { BranchFilter, FilterCard, STAT_GRID, Stat } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatDate, formatMoney } from '@/lib/format'

/** Savdo nuqtasi at a glance: today and the month so far, per branch. Every figure is computed by the backend. */
export function OverviewPage() {
  const [period, setPeriod] = usePeriod() // only the branch is used here
  const q = usePosOverview(period.branchIds)
  const d = q.data

  return (
    <section aria-label="Umumiy ko'rinish" className="flex flex-col gap-4">
      <FilterCard>
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        {d && (
          <p className="text-sm text-muted">
            Bugun: {formatDate(d.today.date_to)} · Oy boshidan: {formatDate(d.month.date_from)}
          </p>
        )}
      </FilterCard>
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      {q.isPending && <SkeletonRows />}
      {d && (
        <>
          <Figures title="Bugun" p={d.today} />
          <Figures title="Shu oy" p={d.month} />
          <Card>
            <CardHeader title="Filiallar bo'yicha (shu oy)" icon={<IconChart size={16} />} />
            <ScrollArea className={`${WRAP} rounded-t-none border-0 shadow-none`}>
              <table className={`${TABLE} min-w-[52rem]`}>
                <thead>
                  <tr>
                    <th className={TH}>Filial</th>
                    <th className={`${TH} ${NUM}`}>Sof savdo</th>
                    <th className={`${TH} ${NUM}`}>Cheklar</th>
                    <th className={`${TH} ${NUM}`}>O'rtacha chek</th>
                    <th className={`${TH} ${NUM}`}>Naqd</th>
                    <th className={`${TH} ${NUM}`}>Tushgan pul</th>
                    <th className={`${TH} ${NUM}`}>Nasiya</th>
                  </tr>
                </thead>
                <tbody>
                  {d.month.by_branch.map((b) => (
                    <tr key={b.branch_id}>
                      <td className={`${TD} font-medium`}>{b.branch_name ?? '—'}</td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(b.sales)}</td>
                      <td className={`${TD} ${NUM}`}>
                        {b.checks}
                        {b.returns > 0 && <span className="block text-xs text-muted">{b.returns} qaytarish</span>}
                      </td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(b.avg_check)}</td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(b.cash)}</td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(b.received)}</td>
                      <td className={`${TD} ${NUM} text-warn`}>{formatMoney(b.credit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          </Card>
        </>
      )}
    </section>
  )
}

function Figures({ title, p }: { title: string; p: OverviewPeriod }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold tracking-wide text-muted uppercase">{title}</h2>
      <div className={STAT_GRID}>
        <Stat label="Sof savdo" value={formatMoney(p.sales)} hint={`${p.checks} ta chek${p.returns ? `, ${p.returns} qaytarish` : ''}`} icon={<IconChart size={18} />} />
        <Stat label="O'rtacha chek" value={formatMoney(p.avg_check)} icon={<IconReceipt size={18} />} />
        <Stat label="Tushgan pul" value={formatMoney(p.received)} hint={`shundan naqd ${formatMoney(p.cash)}`} icon={<IconWallet size={18} />} tone="ok" />
        <Stat label="Nasiyaga" value={formatMoney(p.credit)} hint="Pul tushmagan, mijoz qarziga" icon={<IconCoins size={18} />} tone="warn" />
      </div>
    </section>
  )
}
