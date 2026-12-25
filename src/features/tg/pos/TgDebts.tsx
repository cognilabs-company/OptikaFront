import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { CUSTOMERS_SUMMARY_PAGE, useCustomerDebt, useCustomerSearch, useCustomerTotals } from '@/api/pos'
import { IconChevronRight, IconUsers } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Pager } from '@/components/Pager'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { DebtPanel } from '@/features/pos/DebtPanel'
import { formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'
import { formatPhone } from '@/lib/phone'

import { useBack, useTgPos } from './useTgPos'

interface Person {
  id: string
  name: string
  phone: string | null
  debt?: string
}

/** Who owes money: a customer who came only to pay needs no cart. A typed name looks among all the customers. */
export function TgDebts({ q }: { q: string }) {
  const { register, session } = useTgPos()
  const [offset, setOffset] = useState(0)
  const [chosen, setChosen] = useState<Person | null>(null)
  const typed = q !== ''
  const debtors = useCustomerTotals({ branchId: register.branch_id, inDebt: true, offset }, !typed)
  const found = useCustomerSearch(q)
  const list = typed ? found : debtors
  const people: Person[] | undefined = typed
    ? found.data?.map((c) => ({ id: c.id, name: c.full_name, phone: c.phone ?? null }))
    : debtors.data?.items.map((c) => ({ id: c.customer_id, name: c.full_name, phone: c.phone, debt: c.debt }))
  const close = () => setChosen(null)
  useBack(chosen !== null, close)

  return (
    <>
      {list.isPending ? (
        <SkeletonRows rows={6} />
      ) : !people ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : people.length === 0 ? (
        <EmptyState
          icon={<IconUsers size={22} />}
          title={typed ? 'Mijoz topilmadi' : "Bu filialda qarzdor yo'q"}
          hint={typed ? 'Ism yoki telefonni tekshiring' : 'Boshqa filial mijozini ismi yoki telefoni bilan qidiring'}
        />
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Mijozlar">
          {people.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setChosen(p)}
                className="flex min-h-16 w-full touch-manipulation items-center gap-2 rounded-lg border border-line bg-surface p-3.5 text-left shadow-card transition-colors active:bg-line-soft"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{p.name}</span>
                  {p.phone && <span className="block text-xs text-muted tabular-nums">{formatPhone(p.phone)}</span>}
                </span>
                {p.debt && <strong className="font-semibold whitespace-nowrap text-danger tabular-nums">{formatMoney(p.debt)}</strong>}
                <IconChevronRight size={18} className="shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!typed && debtors.data && debtors.data.total > CUSTOMERS_SUMMARY_PAGE && (
        <Pager total={debtors.data.total} limit={CUSTOMERS_SUMMARY_PAGE} offset={offset} onChange={setOffset} />
      )}
      <Modal
        open={chosen !== null}
        onClose={close}
        title={chosen?.name ?? ''}
        description={chosen?.phone ? formatPhone(chosen.phone) : undefined}
      >
        {chosen && (
          <div className="flex flex-col gap-3">
            <DebtPanel key={chosen.id} customerId={chosen.id} register={register} session={session} startOpen />
            <NoDebt customerId={chosen.id} />
          </div>
        )}
      </Modal>
    </>
  )
}

function NoDebt({ customerId }: { customerId: string }) {
  const debt = useCustomerDebt(customerId)
  if (debt.isPending) return <SkeletonRows rows={2} />
  if (!debt.data || toTiyin(debt.data.debt) > 0n) return null
  return <p className="text-sm text-muted">Mijozning nasiya qarzi yo'q.</p>
}
