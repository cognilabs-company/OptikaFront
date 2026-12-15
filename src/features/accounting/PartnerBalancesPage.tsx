
import { usePartnerBalances, usePartnerNames } from '@/api/accounting'
import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { Select } from '@/components/Select'
import { IconUsers } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { FilterCard } from '@/features/reports/Filters'
import { formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'

import { useUrlParam } from './helpers'
import { DEFAULT_PARTNER_ACCOUNT, PARTNER_ACCOUNTS, PARTNER_TYPE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function PartnerBalancesPage() {
  const [account, setAccount] = useUrlParam('account')
  const [type, setType] = useUrlParam('type')
  const [branchId, setBranch] = useUrlParam('branch')
  const branches = useBranches().data ?? []
  const spec = PARTNER_ACCOUNTS.find((a) => a.code === account) ?? DEFAULT_PARTNER_ACCOUNT
  const partnerType = spec.types.includes(type) ? type : spec.firstType
  const balances = usePartnerBalances({ account: spec.code, partnerType, branchId })
  const rows = [...(balances.data ?? [])].sort((a, b) => (toTiyin(b.balance) > toTiyin(a.balance) ? 1 : -1))
  const name = usePartnerNames(partnerType, rows.map((r) => r.partner_id ?? ''))

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-72">
          <Select label="Hisob" value={spec.code} onChange={(v) => { setAccount(v) }} options={PARTNER_ACCOUNTS.map((a) => ({ value: a.code, label: a.label }))} />
        </div>
        {spec.types.length > 1 && (
          <div className="w-full sm:w-48">
            <Select label="Hamkor turi" value={partnerType} onChange={setType} options={spec.types.map((t) => ({ value: t, label: PARTNER_TYPE_LABEL[t] ?? t }))} />
          </div>
        )}
        {branches.length > 1 && (
          <div className="w-full sm:w-52">
            <Select label="Filial" value={branchId} onChange={setBranch} options={[{ value: '', label: 'Barcha filiallar' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
          </div>
        )}
      </FilterCard>
      {balances.isError && <ErrorState message={errorMessage(balances.error)} onRetry={() => void balances.refetch()} />}
      {balances.isPending && <SkeletonRows />}
      {balances.data && rows.length === 0 && <EmptyState icon={<IconUsers size={22} />} title="Qoldiq yo'q" hint="Bu hisob bo'yicha hamkorlar qoldig'i yo'q." />}
      {rows.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>{PARTNER_TYPE_LABEL[partnerType]}</th>
                <th className={`${TH} ${NUM}`}>Qoldiq</th>
                <th className={TH}>Kim kimga qarz</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const v = toTiyin(r.balance)
                return (
                  <tr key={r.partner_id ?? 'none'}>
                    <td className={`${TD} font-medium`}>{r.partner_id ? name(r.partner_id) : 'Hamkorsiz'}</td>
                    <td className={`${TD} ${NUM}`}>{formatMoney(r.balance)}</td>
                    <td className={TD}>{v === 0n ? '—' : v > 0n ? 'Hamkor bizga qarz (debet)' : 'Biz hamkorga qarz (kredit)'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </div>
  )
}
