import { useIsMutating } from '@tanstack/react-query'
import { useId, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { ORDERS_PAGE, checkoutKey, useOrders } from '@/api/pos'
import type { OrderFilter } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { Pager } from '@/components/Pager'
import { Alert, PageSpinner } from '@/components/ui'
import { OrderDetail } from '@/features/pos/OrderDetail'
import { orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { formatDateTime, formatMoney } from '@/lib/format'
import { useDebounce } from '@/lib/useDebounce'

const VIEWS: { id: OrderFilter['view']; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'preorders', label: 'Oldindan buyurtmalar' },
]

/** Orders after the sale: find one (number, customer, phone), then pay the rest, hand over, refund or cancel. */
export function OrdersView({ register, session }: { register: Register; session: Session }) {
  const id = useId()
  const [text, setText] = useState('')
  const q = useDebounce(text.trim(), 300)
  // while money moves for the open order, it stays open (its result and receipt link must not be lost)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  const [view, setView] = useState<OrderFilter['view']>('all')
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const list = useOrders({ branchId: register.branch_id, q, view, offset })

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section aria-labelledby={`${id}-h`} className="flex min-w-0 flex-col gap-3">
        <h2 id={`${id}-h`} className="sr-only">
          Buyurtmalar ro'yxati
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-56 flex-1 flex-col gap-1">
            <label htmlFor={`${id}-q`} className="text-sm font-medium text-ink">
              Qidirish: raqam, mijoz yoki telefon
            </label>
            <input
              id={`${id}-q`}
              type="search"
              name="order-q"
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                setOffset(0)
              }}
              autoComplete="off"
              spellCheck={false}
              className="rounded-md border border-field px-3 py-2 text-sm"
            />
          </div>
          <fieldset className="flex gap-3 text-sm">
            <legend className="sr-only">Turi</legend>
            {VIEWS.map((v) => (
              <label key={v.id} className="flex items-center gap-1.5">
                <input
                  type="radio"
                  name={`${id}-view`}
                  checked={view === v.id}
                  onChange={() => {
                    setView(v.id)
                    setOffset(0)
                  }}
                />
                {v.label}
              </label>
            ))}
          </fieldset>
        </div>
        {list.isError && <Alert>{errorMessage(list.error)}</Alert>}
        {list.isPending ? (
          <PageSpinner compact />
        ) : list.data && list.data.items.length === 0 ? (
          <p className="rounded-md border border-line bg-surface p-4 text-sm text-muted">
            {q ? `"${q}" bo'yicha buyurtma topilmadi` : "Hali buyurtma yo'q"}
          </p>
        ) : (
          <ul
            aria-label="Buyurtmalar"
            aria-busy={list.isFetching || undefined}
            className="divide-y divide-line-soft rounded-lg border border-line bg-surface"
          >
            {list.data?.items.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-current={selected === o.id || undefined}
                  onClick={() => setSelected(o.id)}
                  disabled={busy}
                  className="flex w-full flex-col gap-1 px-3 py-2.5 text-left text-sm hover:bg-paper aria-[current]:bg-coat-soft"
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-ink">{o.number}</span>
                    <span className="tabular-nums text-ink">{formatMoney(o.amount_total)}</span>
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-2 text-muted">
                    <span className="min-w-0 truncate">
                      {o.customer_name ?? 'Mijozsiz'} · {formatDateTime(o.created_at)}
                    </span>
                    <span className={`rounded px-1.5 py-0.5 text-xs ${orderStateTone(o)}`}>{orderStateLabel(o)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {list.data && <Pager total={list.data.total} limit={ORDERS_PAGE} offset={offset} onChange={setOffset} />}
      </section>
      <section aria-label="Buyurtma" className="min-w-0">
        {selected ? (
          <OrderDetail key={selected} orderId={selected} register={register} session={session} onOpen={setSelected} />
        ) : (
          <p className="rounded-lg border border-dashed border-line p-6 text-sm text-muted">
            Ro'yxatdan buyurtmani tanlang: qolgan summani to'lash, topshirish, qaytarish yoki bekor qilish shu yerda.
          </p>
        )}
      </section>
    </div>
  )
}
