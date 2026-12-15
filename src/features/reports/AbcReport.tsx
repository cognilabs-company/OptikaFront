import { errorMessage } from '@/api/errors'
import { abcParams, useAbcReport, xlsxUrl } from '@/api/reports'
import type { AbcRow } from '@/api/types'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { IconLayers } from '@/components/icons'
import { Alert, Badge, type BadgeTone, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { formatMoney, formatPercent, formatQty } from '@/lib/format'
import { ShowMore } from '@/components/ShowMore'
import { useShowMore } from '@/lib/useShowMore'

import { BranchFilter, ExcelLink, FilterCard, PeriodFields, Stat } from './Filters'
import { sumMoney } from './totals'
import { usePeriod } from './usePeriod'
import { ScrollArea } from '@/components/ScrollArea'

const GROUP_HINT: Record<string, string> = {
  A: 'daromadning 80% i',
  B: 'keyingi 15%',
  C: 'qolgan 5%: kam sotiladigan',
}
const GROUP_TONE: Record<string, BadgeTone> = { A: 'ok', B: 'warn', C: 'muted' }
const GROUP_TONE_STAT: Record<string, 'ok' | 'warn' | 'coat'> = { A: 'ok', B: 'warn', C: 'coat' }

export function AbcReport() {
  const [period, setPeriod] = usePeriod()
  const params = abcParams(period)
  const report = useAbcReport(params, period.valid)
  const rows = report.data ?? []
  const [limit, showMore] = useShowMore(JSON.stringify(params))
  const group = (g: string): AbcRow[] => rows.filter((r) => r.abc === g)

  return (
    <section aria-label="ABC tahlil" className="flex flex-col gap-4">
      <FilterCard>
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        {period.valid && <ExcelLink href={xlsxUrl('/reports/abc', params)} />}
      </FilterCard>
      <p className="text-sm text-muted">
        Mahsulotlar daromad bo'yicha tartiblangan. <strong>A</strong>: asosiy daromad keltiruvchilar (ularni omborda
        doim saqlang). <strong>C</strong>: daromadga kam hissa qo'shadiganlar (xaridni qisqartirish mumkin).
      </p>
      {!period.valid && (
        <Alert>
          Davr noto'g'ri: boshlanish sanasi oxiridan keyin. Sanalarni almashtiring yoki tez tanlash tugmasini bosing.
        </Alert>
      )}
      {report.isError && <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} />}
      {period.valid && report.isPending && <SkeletonRows />}
      {period.valid && report.data && (
        <>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {['A', 'B', 'C'].map((g) => (
              <Stat
                key={g}
                tone={GROUP_TONE_STAT[g]}
                icon={<IconLayers size={18} />}
                label={`${g} guruh: ${group(g).length} ta mahsulot`}
                value={formatMoney(sumMoney(group(g), (r) => r.net_sales))}
                hint={GROUP_HINT[g]}
              />
            ))}
          </dl>
          {rows.length === 0 ? (
            <EmptyState
              icon={<IconLayers size={22} />}
              title="Bu davrda sotuv yo'q"
              hint="Davrni yoki filialni o'zgartirib ko'ring."
            />
          ) : (
            <>
              <ScrollArea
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
                          <Badge tone={GROUP_TONE[r.abc] ?? 'neutral'}>{r.abc}</Badge>
                        </td>
                        <td className={`${TD} font-medium text-ink`}>{r.name}</td>
                        <td className={`${TD} ${NUM}`}>{formatQty(r.qty)}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(r.net_sales)}</td>
                        <td className={`${TD} ${NUM}`}>{formatPercent(r.share_pct)}</td>
                        <td className={`${TD} ${NUM}`}>{formatPercent(r.cum_pct)}</td>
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
