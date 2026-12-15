import { errorMessage } from '@/api/errors'
import { useAccountStatement, useFinAccounts } from '@/api/treasury'
import { Select } from '@/components/Select'
import { IconBook } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { moneyIn, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatDate } from '@/lib/format'

import { SOURCE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function StatementPage() {
  const accounts = useFinAccounts().data ?? []
  const [period, setPeriod] = usePeriod()
  const [account, setAccount] = useUrlParam('account')
  const id = accounts.some((a) => a.id === account) ? account : ''
  const stmt = useAccountStatement({ id, dateFrom: period.dateFrom, dateTo: period.dateTo }, period.valid)
  const d = stmt.data
  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-72">
          <Select label="Hisob" value={id} onChange={setAccount} options={accounts.map((a) => ({ value: a.id, label: a.name, hint: a.currency }))} />
        </div>
        <PeriodFields period={period} onChange={setPeriod} />
      </FilterCard>
      {!id && <EmptyState icon={<IconBook size={22} />} title="Hisobni tanlang" hint="Kassa kitobi tanlangan hisob va davr bo'yicha chiqadi." />}
      {id && stmt.isError && <ErrorState message={errorMessage(stmt.error)} onRetry={() => void stmt.refetch()} />}
      {id && stmt.isPending && period.valid && <SkeletonRows />}
      {d && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Sana</th>
                <th className={TH}>Raqam</th>
                <th className={TH}>Manba</th>
                <th className={TH}>Izoh</th>
                <th className={`${TH} ${NUM}`}>Kirim</th>
                <th className={`${TH} ${NUM}`}>Chiqim</th>
                <th className={`${TH} ${NUM}`}>Qoldiq</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-paper">
                <td className={`${TD} font-medium`} colSpan={6}>Boshlang'ich qoldiq ({d.account})</td>
                <td className={`${TD} ${NUM} font-medium`}>{moneyIn(d.opening, d.currency)}</td>
              </tr>
              {d.lines.length === 0 && (
                <tr>
                  <td className={`${TD} text-muted`} colSpan={7}>Davrda harakat yo'q</td>
                </tr>
              )}
              {d.lines.map((l, i) => (
                <tr key={`${l.number ?? ''}-${i}`}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(l.date)}</td>
                  <td className={TD}>{l.number ?? '—'}</td>
                  <td className={TD}>{l.source_type ? (SOURCE_LABEL[l.source_type] ?? l.source_type) : '—'}</td>
                  <td className={TD}>{l.ref ?? '—'}</td>
                  <td className={`${TD} ${NUM}`}>{Number(l.in) > 0 ? moneyIn(l.in, d.currency) : ''}</td>
                  <td className={`${TD} ${NUM}`}>{Number(l.out) > 0 ? moneyIn(l.out, d.currency) : ''}</td>
                  <td className={`${TD} ${NUM}`}>{moneyIn(l.balance, d.currency)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td className={`${TD} font-semibold`} colSpan={4}>Aylanma va oxirgi qoldiq</td>
                <td className={`${TD} ${NUM} font-semibold`}>{moneyIn(d.in, d.currency)}</td>
                <td className={`${TD} ${NUM} font-semibold`}>{moneyIn(d.out, d.currency)}</td>
                <td className={`${TD} ${NUM} font-semibold`}>{moneyIn(d.closing, d.currency)}</td>
              </tr>
            </tfoot>
          </table>
        </ScrollArea>
      )}
    </div>
  )
}
