import { useCommissionHistory, historyApiParams } from '@/api/commission'
import { errorMessage } from '@/api/errors'
import { IconBook } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { PartnerPicker } from '@/features/accounting/PartnerPicker'
import { PrintButton } from '@/features/accounting/common'
import { apiUrl, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatDate, formatMoney } from '@/lib/format'
import { ScrollArea } from '@/components/ScrollArea'

const TYPES = ['doctor', 'employee']

export function HistoryPage() {
  const [period, setPeriod] = usePeriod()
  const [type, setType] = useUrlParam('type')
  const [who, setWho] = useUrlParam('who')
  const beneficiaryType = TYPES.includes(type) ? type : 'doctor'
  const params = { beneficiaryType, beneficiaryId: who, dateFrom: period.dateFrom, dateTo: period.dateTo }
  const ready = who !== '' && period.valid
  const hist = useCommissionHistory(params, ready)
  const d = hist.data
  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <PartnerPicker type={beneficiaryType} id={who} required types={TYPES} label="Kim" onChange={(t, id) => { setType(t); setWho(id) }} />
        <PeriodFields period={period} onChange={setPeriod} />
        {ready && (
          <span className="sm:ml-auto">
            <PrintButton href={apiUrl('/commission/history', { ...historyApiParams(params), format: 'html' })} />
          </span>
        )}
      </FilterCard>
      {!ready && <EmptyState icon={<IconBook size={22} />} title="Shaxsni tanlang" hint="Shifokor yoki xodimni tanlang: hisoblangan va to'langan komissiya tarixi chiqadi." />}
      {ready && hist.isError && <ErrorState message={errorMessage(hist.error)} onRetry={() => void hist.refetch()} />}
      {ready && hist.isPending && <SkeletonRows />}
      {d && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Sana</th>
                <th className={TH}>Raqam</th>
                <th className={TH}>Izoh</th>
                <th className={`${TH} ${NUM}`}>Hisoblandi</th>
                <th className={`${TH} ${NUM}`}>To'landi</th>
                <th className={`${TH} ${NUM}`}>Qoldiq (qarzimiz)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-paper">
                <td className={`${TD} font-medium`} colSpan={5}>Boshlang'ich qoldiq</td>
                <td className={`${TD} ${NUM} font-medium`}>{formatMoney(d.opening)}</td>
              </tr>
              {d.lines.length === 0 && (
                <tr>
                  <td className={`${TD} text-muted`} colSpan={6}>Davrda harakat yo'q</td>
                </tr>
              )}
              {d.lines.map((l, i) => (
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
                <td className={`${TD} font-semibold`} colSpan={3}>Jami va oxirgi qoldiq</td>
                <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(d.debit)}</td>
                <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(d.credit)}</td>
                <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(d.closing)}</td>
              </tr>
            </tfoot>
          </table>
        </ScrollArea>
      )}
    </div>
  )
}
