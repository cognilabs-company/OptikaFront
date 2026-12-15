import { useState } from 'react'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { usePayouts } from '@/api/commission'
import { Pager } from '@/components/Pager'
import { IconCoins, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Button, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { useBranchNames } from '@/features/accounting/helpers'
import { formatDate, formatMoney } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { usePaging } from '@/lib/urlParams'

import { BENEFICIARY_LABEL } from './labels'
import { useBeneficiaryName } from './names'
import { PayModal } from './PayModal'
import { ScrollArea } from '@/components/ScrollArea'

export function PayoutsPage() {
  const me = useMe().data
  const [offset, setOffset] = usePaging()
  const payouts = usePayouts(offset)
  const name = useBeneficiaryName()
  const branchName = useBranchNames()
  const [paying, setPaying] = useState(false)
  const page = payouts.data
  return (
    <div className="flex flex-col gap-4">
      {hasPerm(me, 'commission.pay') && (
        <div className="flex justify-end">
          <Button icon={<IconPlus size={16} />} onClick={() => setPaying(true)}>
            Yangi to'lov
          </Button>
        </div>
      )}
      {payouts.isError && <ErrorState message={errorMessage(payouts.error)} onRetry={() => void payouts.refetch()} />}
      {payouts.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && <EmptyState icon={<IconCoins size={22} />} title="To'lov yo'q" hint="Komissiya to'lovlari shu yerda ko'rinadi." />}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${payouts.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Raqam</th>
                <th className={TH}>Sana</th>
                <th className={TH}>Kimga</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Filial</th>
                <th className={TH}>Izoh</th>
                <th className={`${TH} ${NUM}`}>Summa</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((p) => (
                <tr key={p.id}>
                  <td className={`${TD} font-medium whitespace-nowrap`}>{p.number}</td>
                  <td className={`${TD} whitespace-nowrap`}>{p.date ? formatDate(p.date) : '—'}</td>
                  <td className={TD}>{name(p.beneficiary_id)}</td>
                  <td className={TD}>{BENEFICIARY_LABEL[p.beneficiary_type] ?? p.beneficiary_type}</td>
                  <td className={TD}>{branchName(p.branch_id)}</td>
                  <td className={TD}>{p.note ?? '—'}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      {paying && <PayModal onClose={() => setPaying(false)} />}
    </div>
  )
}
