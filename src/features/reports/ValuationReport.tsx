import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useValuation, valuationParams, xlsxUrl } from '@/api/reports'
import type { ValuationBy } from '@/api/reports'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { IconBox, IconCoins } from '@/components/icons'
import { Alert, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { sumQtys } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam } from '@/lib/urlParams'
import { formatMoney, formatQty } from '@/lib/format'
import { ShowMore } from '@/components/ShowMore'
import { useShowMore } from '@/lib/useShowMore'

import { BranchFilter, ExcelLink, FilterCard, FilterSelect, STAT_GRID, Stat } from './Filters'
import { pctOf, sumMoney } from './totals'
import { usePeriod } from './usePeriod'
import { ScrollArea } from '@/components/ScrollArea'

const BY: [ValuationBy, string][] = [
  ['branch', 'Filial'],
  ['category', 'Kategoriya'],
  ['product', 'Mahsulot'],
  ['location', 'Lokatsiya'],
]

export function ValuationReport() {
  const me = useMe().data
  const allowed = hasPerm(me, 'cost.view')
  const [period, setPeriod] = usePeriod()
  const [by, setBy] = useChoiceParam<ValuationBy>(
    'vby',
    BY.map(([k]) => k),
    'branch',
  )
  const params = valuationParams(period.branchIds, by)
  const report = useValuation(params, allowed)
  const rows = report.data ?? []
  const [limit, showMore] = useShowMore(JSON.stringify(params))
  const maxValue = Math.max(0, ...rows.map((r) => Number(r.value)))
  const byLabel = BY.find(([k]) => k === by)?.[1] ?? ''

  if (!allowed) return <Alert>Ombor qiymatini ko'rish uchun tannarxni ko'rish huquqi kerak</Alert>
  return (
    <section aria-label="Ombor qiymati" className="flex flex-col gap-4">
      <FilterCard>
        <FilterSelect
          id="valuation-by"
          label="Guruhlash"
          value={by}
          onChange={(v) => setBy(v as ValuationBy)}
          options={BY.map(([value, label]) => ({ value, label }))}
        />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        <ExcelLink href={xlsxUrl('/reports/stock-valuation', params)} />
      </FilterCard>
      <p className="text-sm text-muted">Hozirgi qoldiq o'rtacha tannarxda (yo'ldagi tovarlar bilan birga).</p>
      {report.isError && <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} />}
      {report.isPending && <SkeletonRows />}
      {report.data && (
        <>
          <dl className={STAT_GRID}>
            <Stat label="Jami qiymat" value={formatMoney(sumMoney(rows, (r) => r.value))} icon={<IconCoins size={18} />} />
            <Stat label="Jami miqdor" value={formatQty(sumQtys(rows.map((r) => r.qty)))} icon={<IconBox size={18} />} />
          </dl>
          {rows.length === 0 ? (
            <EmptyState
              icon={<IconBox size={22} />}
              title="Omborda tovar yo'q"
              hint="Tanlangan filialda qoldiq topilmadi."
            />
          ) : (
            <>
              <ScrollArea
                className={`${WRAP} ${report.isFetching ? 'opacity-60' : ''}`}
                aria-busy={report.isFetching || undefined}
              >
                <table className={TABLE}>
                  <caption className="sr-only">Ombor qiymati: {byLabel} bo'yicha</caption>
                  <thead>
                    <tr>
                      <th className={TH}>{byLabel}</th>
                      <th className={`${TH} ${NUM}`}>Mahsulot turlari</th>
                      <th className={`${TH} ${NUM}`}>Miqdor</th>
                      <th className={`${TH} ${NUM}`}>Qiymati</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((r, i) => (
                      <tr key={r.key ?? `${r.name}#${i}`}>
                        <td className={TD}>
                          <span className="font-medium text-ink">{r.name}</span>
                          <span className="mt-1.5 block h-1.5 rounded-full bg-line-soft" aria-hidden>
                            <span
                              className="block h-1.5 origin-left animate-grow-x rounded-full bg-coat"
                              style={{ width: `${pctOf(r.value, maxValue)}%` }}
                            />
                          </span>
                        </td>
                        <td className={`${TD} ${NUM}`}>{formatQty(String(r.items))}</td>
                        <td className={`${TD} ${NUM}`}>{formatQty(r.qty)}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(r.value)}</td>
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
