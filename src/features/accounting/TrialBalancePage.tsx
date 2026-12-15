import { useTrialBalance } from '@/api/accounting'
import { errorMessage } from '@/api/errors'
import { IconBook } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { BranchFilter, FilterCard, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatMoney } from '@/lib/format'
import { fromTiyin, toTiyin } from '@/lib/money'

import { ACCOUNT_TYPE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function TrialBalancePage() {
  const [period, setPeriod] = usePeriod()
  const rows = useTrialBalance(period, period.valid)
  const data = rows.data ?? []
  const sum = (k: 'debit' | 'credit') => fromTiyin(data.reduce((s, r) => s + toTiyin(r[k]), 0n))

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
      </FilterCard>
      {rows.isError && <ErrorState message={errorMessage(rows.error)} onRetry={() => void rows.refetch()} />}
      {rows.isPending && period.valid && <SkeletonRows rows={8} />}
      {rows.data && data.length === 0 && <EmptyState icon={<IconBook size={22} />} title="Aylanma yo'q" hint="Tanlangan davrda provodka yozilmagan." />}
      {data.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Kod</th>
                <th className={TH}>Hisob</th>
                <th className={TH}>Turi</th>
                <th className={`${TH} ${NUM}`}>Boshlang'ich qoldiq</th>
                <th className={`${TH} ${NUM}`}>Debet aylanma</th>
                <th className={`${TH} ${NUM}`}>Kredit aylanma</th>
                <th className={`${TH} ${NUM}`}>Oxirgi qoldiq</th>
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.code}>
                  <td className={`${TD} font-medium tabular-nums`}>{r.code}</td>
                  <td className={TD}>{r.name}</td>
                  <td className={TD}>{ACCOUNT_TYPE_LABEL[r.type]}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(r.opening)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(r.debit)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(r.credit)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(r.closing)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className={`${TD} font-semibold`} colSpan={4}>Jami aylanma</td>
                <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(sum('debit'))}</td>
                <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(sum('credit'))}</td>
                <td className={TD} />
              </tr>
            </tfoot>
          </table>
        </ScrollArea>
      )}
      <p className="text-xs text-muted">Qoldiq: musbat = debet, manfiy = kredit.</p>
    </div>
  )
}
