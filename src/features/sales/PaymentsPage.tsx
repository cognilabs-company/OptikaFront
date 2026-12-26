import { useSearchParams } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { type PaymentFilter, SALES_PAGE, usePaymentRows, usePaymentTotals, useSaleMethods } from '@/api/sales'
import { IconCoins, IconReceipt, IconWallet } from '@/components/icons'
import { Pager } from '@/components/Pager'
import { ScrollArea } from '@/components/ScrollArea'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { PAYMENT_KIND, paymentTitle } from '@/features/pos/orderLabels'
import { BranchFilter, FilterCard, FilterSelect, PeriodFields, STAT_GRID, Stat } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatDateTime, formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'
import { useChoiceParam, usePaging, useSetParams } from '@/lib/urlParams'

import { METHOD_TYPE } from './labels'

type Kind = PaymentFilter['kind']
const KINDS: readonly { value: Kind; label: string }[] = [
  { value: '', label: 'Hammasi' },
  { value: 'payment', label: PAYMENT_KIND.payment },
  { value: 'deposit', label: PAYMENT_KIND.deposit },
  { value: 'debt_payment', label: PAYMENT_KIND.debt_payment },
  { value: 'refund', label: PAYMENT_KIND.refund },
]

/** Every payment taken at the tills (Odoo: Savdo nuqtasi → To'lovlar); the totals come from the backend. */
export function PaymentsPage() {
  const [period, setPeriod] = usePeriod()
  const [params] = useSearchParams()
  const set = useSetParams()
  const [kind, setKind] = useChoiceParam<Kind>('kind', ['', 'payment', 'deposit', 'debt_payment', 'refund'], '')
  const [offset, setOffset] = usePaging()
  const methods = useSaleMethods().data ?? []
  const methodId = methods.some((m) => m.id === params.get('method')) ? (params.get('method') ?? '') : ''
  const filter: PaymentFilter = {
    branchIds: period.branchIds,
    dateFrom: period.dateFrom,
    dateTo: period.dateTo,
    methodId,
    kind,
  }
  const rows = usePaymentRows(filter, offset)
  const totals = usePaymentTotals(filter)
  const page = rows.data
  const t = totals.data

  return (
    <section aria-label="To'lovlar" className="flex flex-col gap-4">
      <FilterCard>
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        <FilterSelect
          id="sales-payments-method"
          label="To'lov usuli"
          value={methodId}
          onChange={(v) => set({ method: v })}
          options={[{ value: '', label: 'Hammasi' }, ...methods.map((m) => ({ value: m.id, label: m.name }))]}
        />
        <FilterSelect id="sales-payments-kind" label="Turi" value={kind} onChange={(v) => setKind(v as Kind)} options={KINDS} />
      </FilterCard>

      {!period.valid && <ErrorState message="Boshlanish sanasi oxiridan keyin" />}
      {totals.isError && <ErrorState message={errorMessage(totals.error)} onRetry={() => void totals.refetch()} />}
      {t && (
        <div className={STAT_GRID}>
          <Stat label="Kassaga tushgan pul" value={formatMoney(t.received)} hint={`${t.count} ta to'lov`} icon={<IconWallet size={18} />} tone="ok" />
          <Stat label="Qarzga" value={formatMoney(t.credit)} hint="Pul tushmagan, mijoz qarziga" icon={<IconReceipt size={18} />} tone="warn" />
          <Stat label="Qarz to'lovlari" value={formatMoney(t.debt_payments)} hint="Mijozlar qarzini to'ladi" icon={<IconCoins size={18} />} />
          <Stat label="Qaytarilgan pul" value={formatMoney(t.refunds)} hint={`Depozitlar: ${formatMoney(t.deposits)}`} icon={<IconCoins size={18} />} tone="danger" />
        </div>
      )}
      {t && t.by_method.length > 0 && (
        <ul aria-label="To'lov usullari bo'yicha" className="flex flex-wrap gap-2">
          {t.by_method.map((m) => (
            <li key={m.method_id} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm">
              <span className="text-muted">{m.name}:</span>{' '}
              <span className="font-medium tabular-nums text-ink">{formatMoney(m.amount)}</span>
              <span className="text-muted"> · {m.count} ta</span>
            </li>
          ))}
        </ul>
      )}

      {rows.isError && <ErrorState message={errorMessage(rows.error)} onRetry={() => void rows.refetch()} />}
      {rows.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState icon={<IconWallet size={22} />} title="To'lov topilmadi" hint="Tanlangan davr va filtrlar bo'yicha to'lov yo'q." />
      )}
      {page && page.items.length > 0 && (
        <>
          <ScrollArea className={WRAP} aria-busy={rows.isPlaceholderData || undefined}>
            <table className={`${TABLE} min-w-[68rem]`}>
              <thead>
                <tr>
                  <th className={TH}>Sana</th>
                  <th className={TH}>Filial</th>
                  <th className={TH}>Usul</th>
                  <th className={TH}>Turi</th>
                  <th className={TH}>Buyurtma</th>
                  <th className={TH}>Mijoz</th>
                  <th className={TH}>Kassir</th>
                  <th className={`${TH} ${NUM}`}>Summa</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((p) => (
                  <tr key={p.id}>
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTime(p.paid_at)}</td>
                    <td className={TD}>
                      {p.branch_name ?? '—'}
                      <span className="block font-mono text-xs whitespace-nowrap text-muted">{p.session_number}</span>
                    </td>
                    <td className={TD}>
                      {p.method_name}
                      {p.method_name !== METHOD_TYPE[p.method_type] && (
                        <span className="block text-xs text-muted">{METHOD_TYPE[p.method_type]}</span>
                      )}
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{paymentTitle(p.kind, p.method_type)}</td>
                    <td className={`${TD} font-mono whitespace-nowrap`}>{p.order_number ?? '—'}</td>
                    <td className={`${TD} whitespace-nowrap`}>{p.customer_name ?? '—'}</td>
                    <td className={`${TD} whitespace-nowrap`}>{p.cashier_name ?? '—'}</td>
                    <td
                      className={`${TD} ${NUM} font-medium ${toTiyin(p.amount) < 0n ? 'text-danger' : p.method_type === 'credit' ? 'text-warn' : ''}`}
                    >
                      {formatMoney(p.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
          <Pager total={page.total} limit={SALES_PAGE} offset={offset} onChange={setOffset} />
        </>
      )}
    </section>
  )
}
