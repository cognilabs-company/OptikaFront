import { useId, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { CUSTOMERS_SUMMARY_PAGE, useCustomerTotals } from '@/api/pos'
import type { OrderFilter } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { Pager } from '@/components/Pager'
import { ScrollArea } from '@/components/ScrollArea'
import { IconSearch, IconUsers } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Button, Checkbox, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { DebtPayModal } from '@/features/pos/DebtPanel'
import { formatDateTimeShort, formatMoney } from '@/lib/format'
import { useDebounce } from '@/lib/useDebounce'
import { formatPhone } from '@/lib/phone'

/** In-POS Customers summary: order count, total spent, current debt; clicking opens that customer's orders. */
export function PosCustomersTab({
  register,
  session,
  onSelectCustomer,
}: {
  register: Register
  session: Session
  onSelectCustomer: (customer: { id: string; name: string; view?: OrderFilter['view'] }) => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const q = useDebounce(text.trim(), 300)
  const [inDebt, setInDebt] = useState(false)
  const [offset, setOffset] = useState(0)
  const [paying, setPaying] = useState<{ id: string; name: string } | null>(null)
  const list = useCustomerTotals({ branchId: register.branch_id, q, inDebt, offset })

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-56 flex-1 flex-col gap-1.5 sm:max-w-sm">
          <label htmlFor={`${id}-q`} className={LABEL}>
            Qidiruv: ism yoki telefon
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id={`${id}-q`}
              type="search"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setOffset(0)
              }}
              placeholder="Ism yoki telefon…"
              autoComplete="off"
              className={`${FIELD} pl-9`}
            />
          </div>
        </div>
        <div className="pb-2">
          <Checkbox
            label="Faqat qarzi borlar"
            checked={inDebt}
            onChange={(e) => {
              setInDebt(e.target.checked)
              setOffset(0)
            }}
          />
        </div>
      </div>

      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows rows={6} />}
      {list.data && list.data.items.length === 0 && (
        <EmptyState icon={<IconUsers size={22} />} title="Mijoz topilmadi" hint="Qidiruv yoki filtrni o'zgartirib ko'ring." />
      )}
      {list.data && list.data.items.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th scope="col" className={TH}>Mijoz</th>
                <th scope="col" className={TH}>Telefon</th>
                <th scope="col" className={`${TH} ${NUM}`}>Cheklar</th>
                <th scope="col" className={`${TH} ${NUM}`}>Jami xarid</th>
                <th scope="col" className={`${TH} ${NUM}`}>Qarz</th>
                <th scope="col" className={TH}>Oxirgi xarid</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((c) => (
                <tr key={c.customer_id}>
                  <td className={`${TD} font-medium`}>
                    {c.orders === 0 && c.returns === 0 ? (
                      c.full_name // nothing bought here: another branch's orders are not opened at this till
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectCustomer({ id: c.customer_id, name: c.full_name })}
                        className="text-left text-coat hover:underline focus-visible:outline-2 focus-visible:outline-coat"
                      >
                        {c.full_name}
                      </button>
                    )}
                    {c.branches && c.branches.length > (c.orders === 0 ? 0 : 1) && (
                      <span className="block text-xs font-normal text-muted">Xarid qilgan: {c.branches.join(', ')}</span>
                    )}
                  </td>
                  <td className={`${TD} whitespace-nowrap text-muted tabular-nums`}>{c.phone ? formatPhone(c.phone) : '—'}</td>
                  <td className={`${TD} ${NUM}`}>{c.orders}</td>
                  <td className={`${TD} ${NUM} font-semibold text-ink`}>{formatMoney(c.amount)}</td>
                  <td className={`${TD} ${NUM} ${Number(c.debt) > 0 ? 'font-semibold text-danger' : 'text-muted'}`}>
                    {Number(c.debt) > 0 ? (
                      <span className="inline-flex items-center gap-2">
                        {formatMoney(c.debt)}
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`${c.full_name}: qarzni to'lash`}
                          onClick={() => setPaying({ id: c.customer_id, name: c.full_name })}
                        >
                          To'lash
                        </Button>
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className={`${TD} whitespace-nowrap text-muted tabular-nums`}>
                    {c.last_order_at ? formatDateTimeShort(c.last_order_at) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {list.data && (
        <Pager total={list.data.total} limit={CUSTOMERS_SUMMARY_PAGE} offset={offset} onChange={setOffset} />
      )}
      <DebtPayModal customer={paying} register={register} session={session} onClose={() => setPaying(null)} />
    </div>
  )
}
