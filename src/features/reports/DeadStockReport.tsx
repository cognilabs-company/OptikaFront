import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { deadStockParams, useDeadStock, xlsxUrl } from '@/api/reports'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, PageSpinner } from '@/components/ui'

import { hasPerm } from '@/lib/permissions'
import { useChoiceParam } from '@/lib/urlParams'
import { formatDate, formatMoney, formatQty } from '@/lib/format'
import { ShowMore } from '@/components/ShowMore'
import { useShowMore } from '@/lib/useShowMore'

import { BranchFilter, ExcelLink, Select, Stat } from './Filters'
import { sumMoney } from './totals'
import { usePeriod } from './usePeriod'

const DAYS = [30, 60, 90, 180, 365]

export function DeadStockReport() {
  const me = useMe().data
  const showCost = hasPerm(me, 'cost.view')
  const [period, setPeriod] = usePeriod()
  const [daysParam, setDays] = useChoiceParam('days', DAYS.map(String), '90')
  const days = Number(daysParam)
  const query = deadStockParams(period.branchId, days)
  const report = useDeadStock(query)
  const rows = report.data ?? []
  const [limit, showMore] = useShowMore(JSON.stringify(query))

  return (
    <section aria-label="Sotilmayotgan tovarlar" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <Select id="dead-days" label="Sotilmagan muddat" value={String(days)} onChange={setDays}>
          {DAYS.map((d) => (
            <option key={d} value={d}>
              {d}+ kun
            </option>
          ))}
        </Select>
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        <ExcelLink href={xlsxUrl('/reports/dead-stock', query)} />
      </div>
      <p className="text-sm text-muted">
        Omborda bor, lekin {days} kundan beri sotilmagan (yoki hech sotilmagan) tovarlar: muzlab qolgan pul.
      </p>
      {report.isError && <Alert>{errorMessage(report.error)}</Alert>}
      {report.isPending && <PageSpinner />}
      {report.data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Mahsulot qatorlari" value={String(rows.length)} />
            {showCost && (
              <Stat label="Muzlagan qiymat (tannarxda)" value={formatMoney(sumMoney(rows, (r) => r.value))} />
            )}
          </dl>
          {rows.length === 0 ? (
            <p className="text-sm text-muted">Bunday tovar yo'q</p>
          ) : (
            <>
              <div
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
                        <td className={TD}>{r.name}</td>
                        <td className={TD}>{r.barcode ?? '—'}</td>
                        <td className={`${TD} ${NUM}`}>{formatQty(r.qty)}</td>
                        {showCost && <td className={`${TD} ${NUM}`}>{r.value != null ? formatMoney(r.value) : '—'}</td>}
                        <td className={TD}>{r.last_sale ? formatDate(r.last_sale) : 'hech sotilmagan'}</td>
                        <td className={`${TD} ${NUM}`}>{r.idle_days ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ShowMore shown={Math.min(limit, rows.length)} total={rows.length} onMore={showMore} />
            </>
          )}
        </>
      )}
    </section>
  )
}
