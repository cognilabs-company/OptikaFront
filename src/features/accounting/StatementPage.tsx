import { type StatementParams, usePartnerStatement, statementApiParams } from '@/api/accounting'
import { useGlAccounts } from '@/api/accounting'
import { errorMessage } from '@/api/errors'
import { Select } from '@/components/Select'
import { IconBook } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { BranchFilter, FilterCard, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatDate, formatMoney } from '@/lib/format'

import { PrintButton } from './common'
import { apiUrl, useUrlParam } from './helpers'
import { PARTNER_ACCOUNTS } from './labels'
import { PartnerPicker } from './PartnerPicker'
import { ScrollArea } from '@/components/ScrollArea'

export function StatementPage() {
  const [period, setPeriod] = usePeriod()
  const [account, setAccount] = useUrlParam('account')
  const [type, setType] = useUrlParam('type')
  const [partnerId, setPartner] = useUrlParam('partner')
  const accounts = useGlAccounts().data ?? []
  const types = ['customer', 'supplier', 'doctor', 'employee', 'branch']
  const params: StatementParams = {
    account,
    partnerType: types.includes(type) ? type : '',
    partnerId,
    dateFrom: period.dateFrom,
    dateTo: period.dateTo,
    branchIds: period.branchIds,
  }
  const ready = account !== '' && params.partnerType !== '' && partnerId !== '' && period.valid
  const stmt = usePartnerStatement(params, ready)
  const data = stmt.data

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-72">
          <Select
            label="Hisob"
            value={account}
            onChange={setAccount}
            options={[
              ...PARTNER_ACCOUNTS.map((a) => ({ value: a.code, label: a.label })),
              ...accounts.filter((a) => !PARTNER_ACCOUNTS.some((p) => p.code === a.code)).map((a) => ({ value: a.code, label: `${a.code} ${a.name}` })),
            ]}
          />
        </div>
        <PartnerPicker type={params.partnerType} id={partnerId} required onChange={(t, id) => { setType(t); setPartner(id) }} />
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        {ready && (
          <span className="sm:ml-auto">
            <PrintButton href={apiUrl('/accounting/partner-statement', { ...statementApiParams(params), format: 'html' })} />
          </span>
        )}
      </FilterCard>
      {!ready && <EmptyState icon={<IconBook size={22} />} title="Hamkorni tanlang" hint="Hisob, hamkor turi va hamkorni tanlang: akt sverki shu yerda chiqadi." />}
      {ready && stmt.isError && <ErrorState message={errorMessage(stmt.error)} onRetry={() => void stmt.refetch()} />}
      {ready && stmt.isPending && <SkeletonRows />}
      {data && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Sana</th>
                <th className={TH}>Raqam</th>
                <th className={TH}>Izoh</th>
                <th className={`${TH} ${NUM}`}>Debet</th>
                <th className={`${TH} ${NUM}`}>Kredit</th>
                <th className={`${TH} ${NUM}`}>Qoldiq</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-paper">
                <td className={`${TD} font-medium`} colSpan={5}>Boshlang'ich qoldiq</td>
                <td className={`${TD} ${NUM} font-medium`}>{formatMoney(data.opening)}</td>
              </tr>
              {data.lines.length === 0 && (
                <tr>
                  <td className={`${TD} text-muted`} colSpan={6}>Davrda harakat yo'q</td>
                </tr>
              )}
              {data.lines.map((l, i) => (
                <tr key={`${l.number ?? ''}-${i}`}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(l.date)}</td>
                  <td className={TD}>{l.number ?? '—'}</td>
                  <td className={TD}>{l.ref ?? '—'}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(l.debit)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(l.credit)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(l.balance)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className={`${TD} font-semibold`} colSpan={3}>Aylanma va oxirgi qoldiq</td>
                <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(data.debit)}</td>
                <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(data.credit)}</td>
                <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(data.closing)}</td>
              </tr>
            </tfoot>
          </table>
        </ScrollArea>
      )}
    </div>
  )
}
