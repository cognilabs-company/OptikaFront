import { useCashFlow, useIncomeExpense, type IncomeExpenseBy } from '@/api/treasury'
import { errorMessage } from '@/api/errors'
import { Select } from '@/components/Select'
import { IconChart } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Card, CardHeader, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { BranchFilter, FilterCard, PeriodFields, STAT_GRID, Stat } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatMoney, formatMonth } from '@/lib/format'
import { useChoiceParam } from '@/lib/urlParams'

import { FLOW_LABEL, FLOW_TONE, SOURCE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

const BY: [IncomeExpenseBy, string][] = [
  ['category', 'Toifa bo\'yicha'],
  ['branch', 'Filial bo\'yicha'],
  ['month', 'Oy bo\'yicha'],
]

export function ReportsPage() {
  const [period, setPeriod] = usePeriod()
  const [by, setBy] = useChoiceParam<IncomeExpenseBy>('by', BY.map(([k]) => k), 'category')
  const flow = useCashFlow(period, period.valid)
  const ie = useIncomeExpense({ dateFrom: period.dateFrom, dateTo: period.dateTo, branchIds: period.branchIds, by }, period.valid)
  return (
    <div className="flex flex-col gap-5">
      <FilterCard>
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
      </FilterCard>

      <Card>
        <CardHeader title="Pul harakati" icon={<IconChart size={16} />} />
        <div className="flex flex-col gap-4 p-4">
          {flow.isError && <ErrorState message={errorMessage(flow.error)} onRetry={() => void flow.refetch()} />}
          {flow.isPending && period.valid && <SkeletonRows rows={4} />}
          {flow.data && (
            <>
              <div className={STAT_GRID}>
                <Stat label="Kirim" value={formatMoney(flow.data.in)} tone="ok" />
                <Stat label="Chiqim" value={formatMoney(flow.data.out)} tone="warn" />
                <Stat label="Sof natija" value={formatMoney(flow.data.net)} />
              </div>
              {flow.data.rows.length === 0 ? (
                <EmptyState icon={<IconChart size={22} />} title="Harakat yo'q" hint="Tanlangan davrda pul harakati bo'lmagan." />
              ) : (
                <ScrollArea className={WRAP}>
                  <table className={TABLE}>
                    <thead>
                      <tr>
                        <th className={TH}>Manba</th>
                        <th className={`${TH} ${NUM}`}>Kirim</th>
                        <th className={`${TH} ${NUM}`}>Chiqim</th>
                        <th className={`${TH} ${NUM}`}>Sof</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* one source may come as several rows, each with its own name */}
                      {flow.data.rows.map((r) => (
                        <tr key={`${r.source}-${r.name ?? ''}`}>
                          <td className={TD}>{r.name || (SOURCE_LABEL[r.source] ?? r.source)}</td>
                          <td className={`${TD} ${NUM}`}>{formatMoney(r.in)}</td>
                          <td className={`${TD} ${NUM}`}>{formatMoney(r.out)}</td>
                          <td className={`${TD} ${NUM}`}>{formatMoney(r.net)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollArea>
              )}
            </>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader title="Daromad va xarajat" icon={<IconChart size={16} />} actions={<div className="w-44"><Select label="Guruhlash" hideLabel value={by} onChange={(v) => setBy(v as IncomeExpenseBy)} options={BY.map(([value, label]) => ({ value, label }))} /></div>} />
        <div className="p-4">
          {ie.isError && <ErrorState message={errorMessage(ie.error)} onRetry={() => void ie.refetch()} />}
          {ie.isPending && period.valid && <SkeletonRows rows={4} />}
          {ie.data && ie.data.length === 0 && <EmptyState icon={<IconChart size={22} />} title="Ma'lumot yo'q" hint="Tasdiqlangan daromad va xarajat hujjatlari yo'q." />}
          {ie.data && ie.data.length > 0 && (
            <ScrollArea className={WRAP}>
              <table className={TABLE}>
                <thead>
                  <tr>
                    <th className={TH}>Turi</th>
                    <th className={TH}>{by === 'category' ? 'Toifa' : by === 'branch' ? 'Filial' : 'Oy'}</th>
                    <th className={`${TH} ${NUM}`}>Hujjatlar</th>
                    <th className={`${TH} ${NUM}`}>Summa</th>
                  </tr>
                </thead>
                <tbody>
                  {ie.data.map((r) => (
                    <tr key={`${r.type}-${r.key ?? 'none'}`}>
                      <td className={TD}><Badge tone={FLOW_TONE[r.type]}>{FLOW_LABEL[r.type]}</Badge></td>
                      <td className={TD}>{by === 'month' && r.key ? formatMonth(r.key) : (r.name ?? r.key ?? '—')}</td>
                      <td className={`${TD} ${NUM}`}>{r.count}</td>
                      <td className={`${TD} ${NUM}`}>{formatMoney(r.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollArea>
          )}
        </div>
      </Card>
    </div>
  )
}
