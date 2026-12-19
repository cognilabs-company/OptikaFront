import { useParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { useDoctorSummary } from '@/api/customers'
import { errorMessage } from '@/api/errors'
import { ScrollArea } from '@/components/ScrollArea'
import { IconUser } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Card, CardHeader, EmptyState, ErrorState, PageHeader, SkeletonRows, StatCard } from '@/components/ui'
import { FilterCard, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatMoney } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'

/** Doctor detail page: period sales/exams/commission and lifetime accrued/paid/balance broken down by branch. */
export function DoctorPage() {
  const { id } = useParams<{ id: string }>()
  const me = useMe().data
  const canReadCommission = hasPerm(me, 'commission.read')
  const [period, setPeriod] = usePeriod()
  const q = useDoctorSummary(id, { dateFrom: period.dateFrom, dateTo: period.dateTo }, canReadCommission)

  if (!canReadCommission) {
    return (
      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <PageHeader
          title="Shifokor"
          crumbs={[{ label: 'Shifokorlar', to: '/doctors' }, { label: "Ma'lumot" }]}
        />
        <Alert tone="info">Shifokor komissiyasi va statistikasi faqat ruxsati (`commission.read`) bor foydalanuvchilarga ko‘rinadi.</Alert>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <PageHeader
        title={q.data?.full_name ?? 'Shifokor'}
        subtitle="Filiallar bo'yicha sotuv, ko'rik va komissiya"
        crumbs={[{ label: 'Shifokorlar', to: '/doctors' }, { label: q.data?.full_name ?? "Ko'rsatkichlar" }]}
      />
      <FilterCard>
        <PeriodFields period={period} onChange={setPeriod} />
      </FilterCard>

      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      {q.isPending && period.valid && <SkeletonRows rows={5} />}

      {q.data && (
        <>
          <section aria-label="Tanlangan davr ko'rsatkichlari" className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted">Tanlangan davr</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Sotuvlar (davr)" value={String(q.data.orders)} />
              <StatCard label="Ko'riklar (davr)" value={String(q.data.exams)} />
              <StatCard label="Sof sotuv (davr)" value={formatMoney(q.data.net_sales)} />
              <StatCard label="Komissiya (davr)" value={formatMoney(q.data.commission)} />
            </div>
          </section>

          <section aria-label="Butun davr komissiya qoldig'i" className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted">Butun davr (hozirgi qoldiq)</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <StatCard label="Jami hisoblangan" value={formatMoney(q.data.accrued)} />
              <StatCard label="To'langan" value={formatMoney(q.data.paid)} />
              <StatCard label="To'lanishi kerak (qoldiq)" value={formatMoney(q.data.balance)} />
            </div>
          </section>

          <Card>
            <CardHeader title="Filiallar bo'yicha" icon={<IconUser size={16} />} />
            {q.data.by_branch.length === 0 ? (
              <EmptyState icon={<IconUser size={18} />} title="Ma'lumot yo'q" hint="Bu davrda filial bo'yicha ko'rsatkichlar topilmadi." />
            ) : (
              <ScrollArea className={`${WRAP} rounded-none border-0 shadow-none`}>
                <table className={TABLE}>
                  <thead>
                    <tr>
                      <th scope="col" className={TH}>Filial</th>
                      <th scope="col" className={`${TH} ${NUM}`}>Sotuvlar (davr)</th>
                      <th scope="col" className={`${TH} ${NUM}`}>Ko'riklar (davr)</th>
                      <th scope="col" className={`${TH} ${NUM}`}>Sof sotuv (davr)</th>
                      <th scope="col" className={`${TH} ${NUM}`}>Komissiya (davr)</th>
                      <th scope="col" className={`${TH} ${NUM}`}>Hisoblangan (jami)</th>
                      <th scope="col" className={`${TH} ${NUM}`}>To'langan (jami)</th>
                      <th scope="col" className={`${TH} ${NUM}`}>Qoldiq</th>
                    </tr>
                  </thead>
                  <tbody>
                    {q.data.by_branch.map((b) => (
                      <tr key={b.branch_id}>
                        <td className={`${TD} font-medium`}>{b.branch_name ?? '—'}</td>
                        <td className={`${TD} ${NUM}`}>{b.orders}</td>
                        <td className={`${TD} ${NUM}`}>{b.exams}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(b.net_sales)}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(b.commission)}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(b.accrued)}</td>
                        <td className={`${TD} ${NUM}`}>{formatMoney(b.paid)}</td>
                        <td className={`${TD} ${NUM} font-semibold text-ink`}>{formatMoney(b.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
