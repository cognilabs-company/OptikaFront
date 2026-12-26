import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { deadStockParams, useDeadStock, xlsxUrl } from '@/api/reports'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { IconBox, IconCoins, IconTrendDown } from '@/components/icons'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam } from '@/lib/urlParams'
import { formatDate, formatMoney, formatQty } from '@/lib/format'
import { ShowMore } from '@/components/ShowMore'
import { useShowMore } from '@/lib/useShowMore'

import { BranchFilter, ExcelLink, FilterCard, FilterSelect, STAT_GRID, Stat } from './Filters'
import { sumMoney } from './totals'
import { usePeriod } from './usePeriod'
import { ScrollArea } from '@/components/ScrollArea'

const DAYS = [30, 60, 90, 180, 365]

export function DeadStockReport() {
  const me = useMe().data
  const showCost = hasPerm(me, 'cost.view')
  const [period, setPeriod] = usePeriod()
  const [daysParam, setDays] = useChoiceParam('days', DAYS.map(String), '90')
  const days = Number(daysParam)
  const query = deadStockParams(period.branchIds, days)
  const report = useDeadStock(query)
  const rows = report.data ?? []
  const [limit, showMore] = useShowMore(JSON.stringify(query))

  return (
    <section aria-label="Sotilmayotgan tovarlar" className="flex flex-col gap-4">
      <FilterCard>
        <FilterSelect
          id="dead-days"
          label="Sotilmagan muddat"
          value={String(days)}
          onChange={setDays}
          options={DAYS.map((d) => ({ value: String(d), label: `${d}+ kun` }))}
        />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        <ExcelLink href={xlsxUrl('/reports/dead-stock', query)} />
      </FilterCard>
      <p className="text-sm text-muted">
        Omborda bor, lekin {days} kundan beri sotilmagan (yoki hech sotilmagan) tovarlar: muzlab qolgan pul.
      </p>
      {report.isError && <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} />}
      {report.isPending && <SkeletonRows />}
      {report.data && (
        <>
          <dl className={STAT_GRID}>
            <Stat label="Mahsulot qatorlari" value={String(rows.length)} icon={<IconBox size={18} />} />
            {showCost && (
              <Stat
                label="Muzlagan qiymat (tannarxda)"
                value={formatMoney(sumMoney(rows, (r) => r.value))}
                icon={<IconCoins size={18} />}
                tone="warn"
              />
            )}
          </dl>
          {rows.length === 0 ? (
            <EmptyState
              icon={<IconTrendDown size={22} />}
              title="Bunday tovar yo'q"
              hint="Sotilmagan muddatni yoki filialni o'zgartirib ko'ring."
            />
          ) : (
            <>
              <ScrollArea
                className={`${WRAP} ${report.isFetching ? 'opacity-60' : ''}`}
                aria-busy={report.isFetching || undefined}
              >
                <table className={TABLE}>
                  <caption className="sr-only">Sotilmayotgan tovarlar</caption>
                  <thead>
                    <tr>
                      <th className={TH}>Filial</th>
                      <th className={TH}>Mahsulot</th>
                      <th className={TH}>Shtrix-kod</th>
                      <th className={`${TH} ${NUM}`}>Qoldiq</th>
                      {showCost && <th className={`${TH} ${NUM}`}>Qiymati</th>}
                      <th className={TH}>Oxirgi sotuv</th>
                      <th className={`${TH} ${NUM}`}>Harakatsiz (kun)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((r) => (
                      <tr key={`${r.branch_id}|${r.variant_id}`}>
                        <td className={TD}>{r.branch}</td>
                        <td className={`${TD} font-medium text-ink`}>{r.name}</td>
                        <td className={TD}>{r.barcode ?? '—'}</td>
                        <td className={`${TD} ${NUM}`}>{formatQty(r.qty)}</td>
                        {showCost && <td className={`${TD} ${NUM}`}>{r.value != null ? formatMoney(r.value) : '—'}</td>}
                        <td className={TD}>{r.last_sale ? formatDate(r.last_sale) : 'hech sotilmagan'}</td>
                        <td className={`${TD} ${NUM}`}>{r.idle_days ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
              <ShowMore shown={Math.min(limit, rows.length)} total={rows.length} onMore={showMore} />
            </>
          )}
        </>
      )}
    </section>
  )
}
