import { type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useKpiBranches, useKpiDoctors, useKpiMasters, useKpiSellers, useKpiSellersDaily } from '@/api/kpi'
import { Segmented } from '@/components/Segmented'
import { TAB_BAR, TabButton } from '@/components/Tabs'
import { IconChart } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { FilterCard, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatDate, formatMoney, formatPercent, formatQty } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam } from '@/lib/urlParams'
import { ScrollArea } from '@/components/ScrollArea'

type View = 'sellers' | 'daily' | 'doctors' | 'masters' | 'branches'
const VIEWS: { key: View; label: string; all: boolean }[] = [
  { key: 'sellers', label: 'Sotuvchilar', all: false },
  { key: 'daily', label: 'Sotuvchilar (kunlik)', all: false },
  { key: 'doctors', label: 'Shifokorlar', all: true },
  { key: 'masters', label: 'Ustalar', all: false },
  { key: 'branches', label: 'Filiallar', all: true },
]

/** Progress toward the monthly target (the bar caps at 100%, the number does not). */
function Progress({ pct }: { pct: string | null | undefined }) {
  if (pct == null) return <span className="text-muted">Reja yo'q</span>
  const n = Math.max(0, Math.min(100, Number(pct)))
  return (
    <div className="flex min-w-36 items-center gap-2">
      <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(n)} aria-label="Reja bajarilishi" className="h-2 flex-1 overflow-hidden rounded-full bg-line-soft">
        <div className={`h-full rounded-full ${Number(pct) >= 100 ? 'bg-ok' : 'bg-coat'}`} style={{ width: `${n}%` }} />
      </div>
      <span className="w-14 text-right text-xs font-medium tabular-nums">{formatPercent(pct)}</span>
    </div>
  )
}

export function KpiPage() {
  const me = useMe().data
  const readAll = hasPerm(me, 'kpi.read_all')
  const showMargin = hasPerm(me, 'cost.view')
  const views = VIEWS.filter((v) => readAll || !v.all)
  // a master has no sales: their own figures are on the masters' tab
  const workshopOnly = !readAll && hasPerm(me, 'workshop.read') && !hasPerm(me, 'pos.sell')
  const [view, setView] = useChoiceParam<View>('view', views.map((v) => v.key), workshopOnly ? 'masters' : 'sellers')
  const [period, setPeriod] = usePeriod()
  const p = { dateFrom: period.dateFrom, dateTo: period.dateTo }
  const on = (v: View) => view === v && period.valid
  const sellers = useKpiSellers(p, on('sellers'))
  const daily = useKpiSellersDaily(p, on('daily'))
  const [docMode, setDocMode] = useState<'all' | 'branch'>('all')
  const doctors = useKpiDoctors(docMode === 'branch' ? { ...p, by: 'branch' } : p, on('doctors') && readAll)
  const masters = useKpiMasters(p, on('masters'))
  const branches = useKpiBranches(p, on('branches') && readAll)

  const state = (q: { isError: boolean; error: unknown; isPending: boolean; refetch: () => unknown; data?: unknown[] }, body: (rows: never) => ReactNode, emptyText: string): ReactNode => {
    if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
    if (q.isPending) return period.valid ? <SkeletonRows rows={6} /> : null
    if (!q.data || q.data.length === 0) return <EmptyState icon={<IconChart size={22} />} title="Ma'lumot yo'q" hint={emptyText} />
    return body(q.data as never)
  }

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <PeriodFields period={period} onChange={setPeriod} />
      </FilterCard>
      {!readAll && <Alert tone="info">Siz faqat o'zingizning ko'rsatkichlaringizni ko'rasiz.</Alert>}
      <div role="tablist" aria-label="KPI turi" className={TAB_BAR}>
        {views.map((v) => (
          <TabButton key={v.key} selected={view === v.key} onClick={() => setView(v.key)}>
            {v.label}
          </TabButton>
        ))}
      </div>

      {view === 'sellers' &&
        state(sellers, () => (
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Sotuvchi</th>
                  <th className={`${TH} ${NUM}`}>Cheklar</th>
                  <th className={`${TH} ${NUM}`}>Qaytarish</th>
                  <th className={`${TH} ${NUM}`}>Sof sotuv</th>
                  {showMargin && <th className={`${TH} ${NUM}`}>Marja</th>}
                  <th className={`${TH} ${NUM}`}>O'rtacha chek</th>
                  <th className={`${TH} ${NUM}`}>Komissiya</th>
                  <th className={`${TH} ${NUM}`}>Oylik reja</th>
                  <th className={TH}>Reja bajarilishi</th>
                </tr>
              </thead>
              <tbody>
                {(sellers.data ?? []).map((r) => (
                  <tr key={r.employee_id}>
                    <td className={`${TD} font-medium`}>{r.name}</td>
                    <td className={`${TD} ${NUM}`}>{r.orders}</td>
                    <td className={`${TD} ${NUM}`}>{r.returns}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.net_sales)}</td>
                    {showMargin && <td className={`${TD} ${NUM}`}>{r.margin != null ? formatMoney(r.margin) : '—'}</td>}
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.avg_check)}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.commission)}</td>
                    <td className={`${TD} ${NUM}`}>{Number(r.target) > 0 ? formatMoney(r.target) : '—'}</td>
                    <td className={TD}><Progress pct={Number(r.target) > 0 ? r.target_pct : null} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        ), "Tanlangan davrda sotuv yo'q.")}

      {view === 'daily' &&
        state(daily, () => (
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Sana</th>
                  <th className={TH}>Sotuvchi</th>
                  <th className={`${TH} ${NUM}`}>Cheklar</th>
                  <th className={`${TH} ${NUM}`}>Sof sotuv</th>
                  {showMargin && <th className={`${TH} ${NUM}`}>Marja</th>}
                </tr>
              </thead>
              <tbody>
                {(daily.data ?? []).map((r) => (
                  <tr key={`${r.employee_id}-${r.date}`}>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(r.date)}</td>
                    <td className={`${TD} font-medium`}>{r.name}</td>
                    <td className={`${TD} ${NUM}`}>{r.orders}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.net_sales)}</td>
                    {showMargin && <td className={`${TD} ${NUM}`}>{r.margin != null ? formatMoney(r.margin) : '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        ), "Tanlangan davrda sotuv yo'q.")}

      {view === 'doctors' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center">
            <Segmented
              legend="Ko'rinish"
              name="kpi-doctor-mode"
              value={docMode}
              onChange={setDocMode}
              options={[
                { id: 'all', label: 'Umumiy' },
                { id: 'branch', label: "Filiallar bo'yicha" },
              ]}
            />
          </div>
          {state(doctors, () => (
            <ScrollArea className={WRAP}>
              <table className={TABLE}>
                <thead>
                  <tr>
                    <th className={TH}>Shifokor</th>
                    {docMode === 'branch' && <th className={TH}>Filial</th>}
                    <th className={`${TH} ${NUM}`}>Tekshiruvlar</th>
                    <th className={`${TH} ${NUM}`}>Sotuvlar</th>
                    <th className={`${TH} ${NUM}`}>Sof sotuv</th>
                    <th className={`${TH} ${NUM}`}>Konversiya</th>
                    <th className={`${TH} ${NUM}`}>Komissiya</th>
                  </tr>
                </thead>
                <tbody>
                  {(doctors.data ?? []).map((r) => (
                    <tr key={`${r.doctor_id}-${r.branch_id ?? ''}`}>
                      <td className={`${TD} font-medium`}>
                        <Link to={`/doctors/${r.doctor_id}`} className="text-coat hover:underline">
                          {r.name}
                        </Link>
                      </td>
                      {docMode === 'branch' && <td className={TD}>{r.branch_name ?? '—'}</td>}
                      <td className={`${TD} ${NUM}`}>{r.exams ?? '—'}</td>
                      <td className={`${TD} ${NUM}`}>{r.orders}</td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(r.net_sales)}</td>
                      <td className={`${TD} ${NUM}`}>{r.conversion_pct != null ? formatPercent(r.conversion_pct) : '—'}</td>
                      <td className={`${TD} ${NUM}`}>{r.commission != null ? formatMoney(r.commission) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          ), "Tanlangan davrda tekshiruv va sotuv yo'q.")}
        </div>
      )}

      {view === 'masters' &&
        state(masters, () => (
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Usta</th>
                  <th className={`${TH} ${NUM}`}>Bajarilgan ishlar</th>
                  <th className={`${TH} ${NUM}`}>O'rtacha vaqt (soat)</th>
                  <th className={`${TH} ${NUM}`}>Kechikkan</th>
                </tr>
              </thead>
              <tbody>
                {(masters.data ?? []).map((r) => (
                  <tr key={r.employee_id}>
                    <td className={`${TD} font-medium`}>{r.name}</td>
                    <td className={`${TD} ${NUM}`}>{r.jobs_done}</td>
                    <td className={`${TD} ${NUM}`}>{r.avg_hours != null ? formatQty(String(r.avg_hours)) : '—'}</td>
                    <td className={`${TD} ${NUM} ${r.late > 0 ? 'font-semibold text-danger' : ''}`}>{r.late}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        ), "Tanlangan davrda bajarilgan ish yo'q.")}

      {view === 'branches' &&
        state(branches, () => (
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Sana</th>
                  <th className={TH}>Filial</th>
                  <th className={`${TH} ${NUM}`}>Cheklar</th>
                  <th className={`${TH} ${NUM}`}>Sof tushum</th>
                  <th className={`${TH} ${NUM}`}>Naqd</th>
                  <th className={`${TH} ${NUM}`}>Karta</th>
                  <th className={`${TH} ${NUM}`}>Nasiya</th>
                  <th className={`${TH} ${NUM}`}>Boshqa</th>
                  {showMargin && <th className={`${TH} ${NUM}`}>Marja</th>}
                </tr>
              </thead>
              <tbody>
                {(branches.data ?? []).map((r) => (
                  <tr key={`${r.branch_id}-${r.date}`}>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(r.date)}</td>
                    <td className={`${TD} font-medium`}>{r.branch}</td>
                    <td className={`${TD} ${NUM}`}>{r.orders}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.net_sales)}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.payments.cash ?? '0')}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.payments.card ?? '0')}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.payments.credit ?? '0')}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.payments.other ?? '0')}</td>
                    {showMargin && <td className={`${TD} ${NUM}`}>{r.margin != null ? formatMoney(r.margin) : '—'}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        ), "Tanlangan davrda tushum yo'q.")}
    </div>
  )
}
