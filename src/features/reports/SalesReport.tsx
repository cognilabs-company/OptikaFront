import { useSearchParams } from 'react-router-dom'
import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { salesParams, useSalesReport, xlsxUrl } from '@/api/reports'
import type { SalesBy } from '@/api/reports'
import { useCategories } from '@/api/stock'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, PageSpinner } from '@/components/ui'
import { sumQtys, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam } from '@/lib/urlParams'
import { formatMoney, formatPercent, formatQty } from '@/lib/format'
import { ShowMore } from '@/components/ShowMore'
import { useShowMore } from '@/lib/useShowMore'

import { BranchFilter, ExcelLink, PeriodFields, Select, Stat } from './Filters'
import { pctOf, sumMoney } from './totals'
import { usePeriod } from './usePeriod'

const BY: [SalesBy, string][] = [
  ['product', 'Mahsulot'],
  ['variant', "Variant (rang/o'lcham)"],
  ['category', 'Kategoriya'],
  ['brand', 'Brend'],
  ['branch', 'Filial'],
  ['seller', 'Sotuvchi'],
  ['day', 'Kun'],
  ['month', 'Oy'],
]

/** part / whole as "12.3%" in exact integer arithmetic (tiyin), rounded half up. */
function percent(part: string, whole: string): string | undefined {
  const w = toTiyin(whole)
  if (w <= 0n) return undefined
  const p = toTiyin(part) * 2000n
  const tenths = (p / w + (p >= 0n ? 1n : -1n)) / 2n
  const neg = tenths < 0n
  const a = neg ? -tenths : tenths
  return formatPercent(`${neg ? '-' : ''}${a / 10n}.${a % 10n}`)
}

export function SalesReport() {
  const me = useMe().data
  const showCost = hasPerm(me, 'cost.view')
  const [period, setPeriod] = usePeriod()
  const [by, setBy] = useChoiceParam<SalesBy>(
    'by',
    BY.map(([k]) => k),
    'product',
  )
  const categories = useCategories()
  // only a known category id is used (a stale or edited URL falls back to "all"), checked once the list is loaded
  const [params0] = useSearchParams()
  const [categoryId, setCategoryId] = useChoiceParam(
    'category',
    categories.data ? categories.data.map((c) => c.id) : [params0.get('category') ?? ''],
    '',
  )
  const params = salesParams(period, by, categoryId)
  const report = useSalesReport(params, period.valid)
  const rows = report.data ?? []
  const [limit, showMore] = useShowMore(JSON.stringify(params))
  const net = sumMoney(rows, (r) => r.net_sales)
  const margin = sumMoney(rows, (r) => r.margin)
  const maxNet = Math.max(0, ...rows.map((r) => Number(r.net_sales)))
  const byLabel = BY.find(([k]) => k === by)?.[1] ?? ''

  return (
    <section aria-label="Savdo hisoboti" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        <Select id="sales-by" label="Guruhlash" value={by} onChange={(v) => setBy(v as SalesBy)}>
          {BY.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select id="sales-category" label="Kategoriya" value={categoryId} onChange={setCategoryId}>
          <option value="">Hammasi</option>
          {(categories.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.full_name}
            </option>
          ))}
        </Select>
        {period.valid && <ExcelLink href={xlsxUrl('/reports/sales', params)} />}
      </div>

      {!period.valid && <Alert>Davr noto'g'ri: boshlanish sanasi oxiridan keyin. Sanalarni almashtiring yoki tez tanlash tugmasini bosing.</Alert>}
      {report.isError && <Alert>{errorMessage(report.error)}</Alert>}
      {period.valid && report.isPending && <PageSpinner />}
      {period.valid && report.data && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Sof savdo (qaytarishlar ayirilgan)" value={formatMoney(net)} />
            <Stat label="Chegirmalar" value={formatMoney(sumMoney(rows, (r) => r.discount))} />
            <Stat label="Sotilgan miqdor" value={formatQty(sumQtys(rows.map((r) => r.qty)))} />
            {showCost && <Stat label="Yalpi foyda (marja)" value={formatMoney(margin)} hint={percent(margin, net)} />}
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
                  <caption className="sr-only">Savdo: {byLabel} bo'yicha</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={TH}>
                        {byLabel}
                      </th>
                      <th scope="col" className={`${TH} ${NUM}`}>
                        Miqdor
                      </th>
                      <th scope="col" className={`${TH} ${NUM}`}>
                        Cheklar
                      </th>
                      <th scope="col" className={`${TH} ${NUM}`}>
                        Sof savdo
                      </th>
                      <th scope="col" className={`${TH} ${NUM}`}>
                        Chegirma
                      </th>
                      {showCost && (
                        <>
                          <th scope="col" className={`${TH} ${NUM}`}>
                            Tannarx
                          </th>
                          <th scope="col" className={`${TH} ${NUM}`}>
                            Marja
                          </th>
                          <th scope="col" className={`${TH} ${NUM}`}>
                            Marja %
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, limit).map((r, i) => (
                      <tr key={r.key ?? `${r.name}#${i}`}>
                        <td className={TD}>
                          {r.name}
                          <span className="mt-1 block h-1.5 rounded bg-line-soft" aria-hidden>
                            <span
                              className="block h-1.5 rounded bg-coat"
                              style={{ width: `${pctOf(r.net_sales, maxNet)}%` }}
                            />
                          </span>
                        </td>
                        <td className={`${TD} ${NUM}`}>{formatQty(r.qty)}</td>
                        <td className={`${TD} ${NUM}`}>{formatQty(String(r.orders))}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(r.net_sales)}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(r.discount)}</td>
                        {showCost && (
                          <>
                            <td className={`${TD} ${NUM}`}>{r.cost != null ? formatMoney(r.cost) : '—'}</td>
                            <td className={`${TD} ${NUM}`}>{r.margin != null ? formatMoney(r.margin) : '—'}</td>
                            <td className={`${TD} ${NUM}`}>
                              {r.margin_pct != null ? formatPercent(r.margin_pct) : '—'}
                            </td>
                          </>
                        )}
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
