import { errorMessage } from '@/api/errors'
import { abcParams, useAbcReport, xlsxUrl } from '@/api/reports'
import type { AbcRow } from '@/api/types'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, PageSpinner } from '@/components/ui'
import { formatMoney, formatPercent, formatQty } from '@/lib/format'
import { ShowMore } from '@/components/ShowMore'
import { useShowMore } from '@/lib/useShowMore'

import { BranchFilter, ExcelLink, PeriodFields, Stat } from './Filters'
import { sumMoney } from './totals'
import { usePeriod } from './usePeriod'

const GROUP_HINT: Record<string, string> = {
  A: 'daromadning 80% i',
  B: 'keyingi 15%',
  C: 'qolgan 5%: kam sotiladigan',
}
const BADGE: Record<string, string> = {
  A: 'bg-coat-tint text-coat-strong',
  B: 'bg-warn-soft text-warn',
  C: 'bg-line text-ink',
}

export function AbcReport() {
  const [period, setPeriod] = usePeriod()
  const params = abcParams(period)
  const report = useAbcReport(params, period.valid)
  const rows = report.data ?? []
  const [limit, showMore] = useShowMore(JSON.stringify(params))
  const group = (g: string): AbcRow[] => rows.filter((r) => r.abc === g)

  return (
    <section aria-label="ABC tahlil" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        {period.valid && <ExcelLink href={xlsxUrl('/reports/abc', params)} />}
      </div>
      <p className="text-sm text-muted">
        Mahsulotlar daromad bo'yicha tartiblangan. <strong>A</strong>: asosiy daromad keltiruvchilar (ularni omborda
        doim saqlang). <strong>C</strong>: daromadga kam hissa qo'shadiganlar (xaridni qisqartirish mumkin).
      </p>
      {!period.valid && <Alert>Davr noto'g'ri: boshlanish sanasi oxiridan keyin. Sanalarni almashtiring yoki tez tanlash tugmasini bosing.</Alert>}
      {report.isError && <Alert>{errorMessage(report.error)}</Alert>}
      {period.valid && report.isPending && <PageSpinner />}
      {period.valid && report.data && (
        <>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {['A', 'B', 'C'].map((g) => (
              <Stat
                key={g}
                label={`${g} guruh: ${group(g).length} ta mahsulot`}
                value={formatMoney(sumMoney(group(g), (r) => r.net_sales))}
                hint={GROUP_HINT[g]}
              />
            ))}
          </dl>
          {rows.length === 0 ? (
            <p className="text-sm text-muted">Bu davrda sotuv yo'q</p>
          ) : (
            <>
              <div
                className={`${WRAP} ${report.isFetching ? 'opacity-60' : ''}`}
                aria-busy={report.isFetching || undefined}
              >
                <table className={TABLE}>
                  <caption className="sr-only">ABC tahlil</caption>
                  <thead>
                    <tr>
                      <th className={TH}>Guruh</th>
                      <th className={TH}>Mahsulot</th>
                      <th className={`${TH} ${NUM}`}>Miqdor</th>
                      <th className={`${TH} ${NUM}`}>Sof savdo</th>
                      <th className={`${TH} ${NUM}`}>Ulush</th>
                      <th className={`${TH} ${NUM}`}>Jamg'arma</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((r, i) => (
                      <tr key={r.key ?? `${r.name}#${i}`}>
                        <td className={TD}>
                          <span className={`rounded px-2 py-0.5 text-xs font-semibold ${BADGE[r.abc] ?? ''}`}>
                            {r.abc}
                          </span>
                        </td>
                        <td className={TD}>{r.name}</td>
                        <td className={`${TD} ${NUM}`}>{formatQty(r.qty)}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(r.net_sales)}</td>
                        <td className={`${TD} ${NUM}`}>{formatPercent(r.share_pct)}</td>
                        <td className={`${TD} ${NUM}`}>{formatPercent(r.cum_pct)}</td>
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
