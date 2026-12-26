import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useSessionSummary } from '@/api/pos'
import { SALES_PAGE, useShifts } from '@/api/sales'
import type { ShiftRow } from '@/api/types'
import { IconClock } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Pager } from '@/components/Pager'
import { ScrollArea } from '@/components/ScrollArea'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, DefinitionList, EmptyState, ErrorState, PageSpinner, SkeletonRows } from '@/components/ui'
import { BranchFilter, FilterCard, FilterSelect, PeriodFields } from '@/features/reports/Filters'
import { usePeriod } from '@/features/reports/usePeriod'
import { formatDateTime, formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'
import { useChoiceParam, usePaging } from '@/lib/urlParams'

type Status = '' | 'open' | 'closed'

/** Every shift of every till (Odoo: Savdo nuqtasi → Sessiyalar): who opened it, cash in and out, the difference. */
export function ShiftsPage() {
  const [period, setPeriod] = usePeriod()
  const [status, setStatus] = useChoiceParam<Status>('status', ['', 'open', 'closed'], '')
  const [offset, setOffset] = usePaging()
  const [shown, setShown] = useState<ShiftRow | null>(null)
  const shifts = useShifts({ branchIds: period.branchIds, dateFrom: period.dateFrom, dateTo: period.dateTo, status, offset })
  const page = shifts.data

  return (
    <section aria-label="Sessiyalar" className="flex flex-col gap-4">
      <FilterCard>
        <PeriodFields period={period} onChange={setPeriod} />
        <BranchFilter value={period.branchId} onChange={(branch) => setPeriod({ branch })} />
        <FilterSelect
          id="sales-shifts-status"
          label="Holat"
          value={status}
          onChange={(v) => setStatus(v as Status)}
          options={[
            { value: '', label: 'Hammasi' },
            { value: 'open', label: 'Ochiq' },
            { value: 'closed', label: 'Yopilgan' },
          ]}
        />
      </FilterCard>

      {!period.valid && <ErrorState message="Boshlanish sanasi oxiridan keyin" />}
      {shifts.isError && <ErrorState message={errorMessage(shifts.error)} onRetry={() => void shifts.refetch()} />}
      {shifts.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState icon={<IconClock size={22} />} title="Smena topilmadi" hint="Tanlangan davrda ochilgan smena yo'q." />
      )}
      {page && page.items.length > 0 && (
        <>
          <ScrollArea className={WRAP} aria-busy={shifts.isPlaceholderData || undefined}>
            <table className={`${TABLE} min-w-[80rem]`}>
              <thead>
                <tr>
                  <th className={TH}>Smena</th>
                  <th className={TH}>Filial · kassa</th>
                  <th className={TH}>Kassir</th>
                  <th className={TH}>Ochilgan</th>
                  <th className={TH}>Yopilgan</th>
                  <th className={`${TH} ${NUM}`}>Savdo</th>
                  <th className={`${TH} ${NUM}`}>Boshlang'ich</th>
                  <th className={`${TH} ${NUM}`}>Sanalgan</th>
                  <th className={`${TH} ${NUM}`}>Farq</th>
                  <th className={`${TH} ${NUM}`}>Seyfga</th>
                  <th className={TH}>Holat</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((s) => (
                  <tr key={s.id}>
                    <td className={TD}>
                      <button
                        type="button"
                        onClick={() => setShown(s)}
                        aria-label={`${s.number}: Z-hisobot`}
                        className="font-mono font-medium whitespace-nowrap text-coat hover:underline focus-visible:outline-2 focus-visible:outline-coat"
                      >
                        {s.number}
                      </button>
                    </td>
                    <td className={TD}>
                      {s.branch_name ?? '—'}
                      <span className="block text-xs text-muted">{s.register_name ?? '—'}</span>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{s.cashier_name ?? '—'}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDateTime(s.opened_at)}</td>
                    <td className={`${TD} whitespace-nowrap`}>{s.closed_at ? formatDateTime(s.closed_at) : '—'}</td>
                    <td className={`${TD} ${NUM}`}>
                      {formatMoney(s.sales_total)}
                      <span className="block text-xs text-muted">{s.orders} ta chek</span>
                    </td>
                    <td className={`${TD} ${NUM}`} title={s.opening_note ?? undefined}>
                      {formatMoney(s.opening_cash)}
                      {s.opening_diff !== null && toTiyin(s.opening_diff) !== 0n && (
                        <span className="block text-xs whitespace-nowrap">
                          <span className="text-muted">farq </span>
                          <Difference value={s.opening_diff} />
                        </span>
                      )}
                    </td>
                    <td className={`${TD} ${NUM}`}>{s.counted_cash ? formatMoney(s.counted_cash) : '—'}</td>
                    <td className={`${TD} ${NUM}`}>
                      <Difference value={s.difference} />
                    </td>
                    <td className={`${TD} ${NUM}`}>
                      {s.handed_over !== null ? formatMoney(s.handed_over) : '—'}
                      {s.left_cash !== null && toTiyin(s.left_cash) !== 0n && (
                        <span className="block text-xs whitespace-nowrap text-muted">qoldi {formatMoney(s.left_cash)}</span>
                      )}
                    </td>
                    <td className={TD}>
                      {s.status === 'open' ? <Badge tone="coat">Ochiq</Badge> : <Badge tone="ok">Yopilgan</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
          <Pager total={page.total} limit={SALES_PAGE} offset={offset} onChange={setOffset} />
        </>
      )}
      {shown && <ShiftReport shift={shown} onClose={() => setShown(null)} />}
    </section>
  )
}

function Difference({ value }: { value: string | null }) {
  if (value === null) return <span className="text-muted">—</span>
  const v = toTiyin(value)
  if (v === 0n) return <span className="text-ok">0</span>
  return <span className={`font-medium ${v < 0n ? 'text-danger' : 'text-warn'}`}>{formatMoney(value)}</span>
}

/** The shift's X/Z report (Z once closed): sales, returns, money by method, cash expected vs counted. */
function ShiftReport({ shift, onClose }: { shift: ShiftRow; onClose: () => void }) {
  const q = useSessionSummary(shift.id)
  const z = q.data
  const closed = shift.status === 'closed'
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${closed ? 'Z-hisobot' : 'X-hisobot'}: ${shift.number}`}
      description={`${shift.branch_name ?? ''} · ${shift.register_name ?? ''} · ${shift.cashier_name ?? ''}`}
    >
      {q.isPending && <PageSpinner compact />}
      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      {z && (
        <div className="flex flex-col gap-5">
          <DefinitionList
            items={[
              { label: 'Ochilgan', value: formatDateTime(shift.opened_at) },
              { label: 'Yopilgan', value: shift.closed_at ? formatDateTime(shift.closed_at) : 'Ochiq' },
              { label: 'Cheklar', value: `${z.orders} ta sotuv, ${z.returns} ta qaytarish` },
              { label: 'Savdo', value: formatMoney(z.sales_total) },
              { label: 'Qaytarishlar', value: formatMoney(z.returns_total) },
              { label: 'Depozitlar', value: formatMoney(z.deposits) },
              { label: "Qarz to'lovlari", value: formatMoney(z.debt_payments) },
            ]}
          />
          <section aria-label="To'lov usullari bo'yicha" className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-ink">To'lov usullari bo'yicha</h3>
            <ul className="divide-y divide-line-soft rounded-lg border border-line">
              {Object.entries(z.by_method).map(([name, amount]) => (
                <li key={name} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span className="text-ink">{name}</span>
                  <span className="tabular-nums">{formatMoney(amount)}</span>
                </li>
              ))}
              {Object.keys(z.by_method).length === 0 && <li className="px-4 py-2.5 text-sm text-muted">To'lov yo'q</li>}
            </ul>
          </section>
          <DefinitionList
            items={[
              { label: "Boshlang'ich naqd", value: formatMoney(shift.opening_cash) },
              { label: 'Ochilishdagi farq', value: <Difference value={shift.opening_diff} /> },
              ...(shift.opening_note ? [{ label: 'Farq sababi', value: shift.opening_note }] : []),
              { label: 'Kassaga kiritilgan', value: formatMoney(z.cash_in) },
              { label: 'Kassadan olingan', value: formatMoney(z.cash_out) },
              { label: 'Kutilgan naqd', value: formatMoney(z.expected_cash) },
              { label: 'Sanalgan naqd', value: shift.counted_cash ? formatMoney(shift.counted_cash) : '—' },
              { label: 'Farq', value: <Difference value={shift.difference} /> },
              { label: 'Seyfga topshirildi', value: shift.handed_over ? formatMoney(shift.handed_over) : '—' },
              { label: 'Kassada qoldi', value: shift.left_cash ? formatMoney(shift.left_cash) : '—' },
            ]}
          />
        </div>
      )}
    </Modal>
  )
}
