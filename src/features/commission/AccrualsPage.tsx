import { useAccruals } from '@/api/commission'
import { errorMessage } from '@/api/errors'
import { DateField } from '@/components/DateField'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { IconPercent } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useBranchNames, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { formatDate, formatMoney, formatPercent } from '@/lib/format'
import { usePaging } from '@/lib/urlParams'

import { ROLE_LABEL } from './labels'
import { useBeneficiaryName } from './names'
import { ScrollArea } from '@/components/ScrollArea'

export function AccrualsPage() {
  const [role, setRole] = useUrlParam('role')
  const [dateFrom, setFrom] = useUrlParam('from')
  const [dateTo, setTo] = useUrlParam('to')
  const [offset, setOffset] = usePaging()
  const accruals = useAccruals({ role, dateFrom, dateTo, offset })
  const name = useBeneficiaryName()
  const branchName = useBranchNames()
  const page = accruals.data
  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-48">
          <Select label="Rol" value={role} onChange={setRole} options={[{ value: '', label: 'Hammasi' }, ...Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        <div className="w-full sm:w-44">
          <DateField label="Sanadan" value={dateFrom} max={dateTo || undefined} onChange={setFrom} />
        </div>
        <div className="w-full sm:w-44">
          <DateField label="Sanagacha" value={dateTo} min={dateFrom || undefined} onChange={setTo} />
        </div>
      </FilterCard>
      {accruals.isError && <ErrorState message={errorMessage(accruals.error)} onRetry={() => void accruals.refetch()} />}
      {accruals.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && <EmptyState icon={<IconPercent size={22} />} title="Hisoblangan komissiya yo'q" hint="Komissiya hisoblangach, sotuv bo'yicha qatorlar shu yerda ko'rinadi." />}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${accruals.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Sotuv sanasi</th>
                <th className={TH}>Kimga</th>
                <th className={TH}>Rol</th>
                <th className={TH}>Filial</th>
                <th className={`${TH} ${NUM}`}>Baza</th>
                <th className={`${TH} ${NUM}`}>Foiz</th>
                <th className={`${TH} ${NUM}`}>Komissiya</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((a) => (
                <tr key={a.id}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(a.order_date)}</td>
                  <td className={`${TD} font-medium`}>{name(a.beneficiary_id)}</td>
                  <td className={TD}>{ROLE_LABEL[a.role]}</td>
                  <td className={TD}>{branchName(a.branch_id)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(a.base_amount)}</td>
                  <td className={`${TD} ${NUM}`}>{formatPercent(a.pct)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(a.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
    </div>
  )
}
