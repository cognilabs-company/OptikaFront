import { useState } from 'react'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { useCommissionBalances } from '@/api/commission'
import { Select } from '@/components/Select'
import { IconPercent } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Button, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useBranchNames, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

import { BENEFICIARY_LABEL } from './labels'
import { PayModal, type PayPreset } from './PayModal'
import { ScrollArea } from '@/components/ScrollArea'

export function BalancesPage() {
  const me = useMe().data
  const canPay = hasPerm(me, 'commission.pay')
  const [type, setType] = useUrlParam('type')
  const [branchId, setBranch] = useUrlParam('branch')
  const branches = useBranches().data ?? []
  const branchName = useBranchNames()
  const balances = useCommissionBalances({ beneficiaryType: type, branchId })
  const [paying, setPaying] = useState<PayPreset | null>(null)
  const rows = balances.data ?? []
  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-48">
          <Select label="Kim" value={type} onChange={setType} options={[{ value: '', label: 'Hammasi' }, ...Object.entries(BENEFICIARY_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        {branches.length > 1 && (
          <div className="w-full sm:w-52">
            <Select label="Filial" value={branchId} onChange={setBranch} options={[{ value: '', label: 'Barcha filiallar' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
          </div>
        )}
      </FilterCard>
      {balances.isError && <ErrorState message={errorMessage(balances.error)} onRetry={() => void balances.refetch()} />}
      {balances.isPending && <SkeletonRows />}
      {balances.data && rows.length === 0 && <EmptyState icon={<IconPercent size={22} />} title="Qoldiq yo'q" hint="Hisoblangan va to'langan komissiya farqi shu yerda ko'rinadi." />}
      {rows.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Kimga</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Filial</th>
                <th className={`${TH} ${NUM}`}>Hisoblangan</th>
                <th className={`${TH} ${NUM}`}>To'langan</th>
                <th className={`${TH} ${NUM}`}>Kutilmoqda</th>
                <th className={`${TH} ${NUM}`}>Qarzimiz (faol)</th>
                {canPay && <th className={TH}><span className="sr-only">Amallar</span></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={`${b.beneficiary_type}-${b.beneficiary_id}-${b.branch_id ?? ''}`}>
                  <td className={`${TD} font-medium`}>{b.name}</td>
                  <td className={TD}>{BENEFICIARY_LABEL[b.beneficiary_type] ?? b.beneficiary_type}</td>
                  <td className={TD}>{branchName(b.branch_id)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(b.accrued)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(b.paid)}</td>
                  <td className={`${TD} ${NUM} ${toTiyin(b.pending) > 0n ? 'text-warn' : 'text-muted'}`}>
                    {toTiyin(b.pending) > 0n ? formatMoney(b.pending) : '—'}
                  </td>
                  <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(b.balance)}</td>
                  {canPay && (
                    <td className={`${TD} text-right`}>
                      {toTiyin(b.balance) > 0n && (
                        <Button size="sm" variant="secondary" disabled={!b.branch_id} onClick={() => setPaying({ type: b.beneficiary_type, id: b.beneficiary_id, name: b.name, branchId: b.branch_id ?? '', balance: b.balance })}>
                          To'lash
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {paying && <PayModal preset={paying} onClose={() => setPaying(null)} />}
    </div>
  )
}
