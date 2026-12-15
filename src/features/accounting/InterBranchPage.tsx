import { useInterBranchBalances } from '@/api/accounting'
import { errorMessage } from '@/api/errors'
import { useTransferDestinations } from '@/api/stock'
import { IconTruck } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { formatMoney } from '@/lib/format'
import { ScrollArea } from '@/components/ScrollArea'

export function InterBranchPage() {
  const balances = useInterBranchBalances()
  const branches = useTransferDestinations(true).data ?? []
  const name = (id: string) => branches.find((b) => b.id === id)?.name ?? '…'
  const data = balances.data ?? []
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">Ombor o'tkazmalaridan yig'ilgan qarzlar (4110 hisobi). Qarzni yopish: G'aznachilik → O'tkazmalar.</p>
      {balances.isError && <ErrorState message={errorMessage(balances.error)} onRetry={() => void balances.refetch()} />}
      {balances.isPending && <SkeletonRows rows={4} />}
      {balances.data && data.length === 0 && <EmptyState icon={<IconTruck size={22} />} title="Filiallararo qarz yo'q" hint="O'tkazmalar bo'yicha hisob-kitob yopilgan." />}
      {data.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Qarzdor filial</th>
                <th className={TH}>Qarz oluvchi filial</th>
                <th className={`${TH} ${NUM}`}>Summa</th>
              </tr>
            </thead>
            <tbody>
              {data.map((b) => (
                <tr key={`${b.debtor_branch_id}-${b.creditor_branch_id}`}>
                  <td className={`${TD} font-medium`}>{name(b.debtor_branch_id)}</td>
                  <td className={TD}>{name(b.creditor_branch_id)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(b.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </div>
  )
}
