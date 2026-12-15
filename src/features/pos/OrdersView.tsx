import { useIsMutating } from '@tanstack/react-query'
import { useId, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { ORDERS_PAGE, checkoutKey, useOrders } from '@/api/pos'
import type { OrderFilter } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { Pager } from '@/components/Pager'
import { IconReceipt, IconSearch } from '@/components/icons'
import { Alert, Badge, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { OrderDetail } from '@/features/pos/OrderDetail'
import { Segmented } from '@/features/pos/Segmented'
import { orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { formatDateTimeShort, formatMoney } from '@/lib/format'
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
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section aria-labelledby={`${id}-h`} className="flex min-w-0 flex-col gap-3">
        <h2 id={`${id}-h`} className="sr-only">
          Buyurtmalar ro'yxati
        </h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-56 flex-1 flex-col gap-1.5">
            <label htmlFor={`${id}-q`} className={LABEL}>
              Qidirish: raqam, mijoz yoki telefon
            </label>
            <div className="relative">
              <IconSearch
                size={16}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
              />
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
                className={`${FIELD} pl-9`}
              />
            </div>
          </div>
          <Segmented
            legend="Turi"
            name={`${id}-view`}
            options={VIEWS}
            value={view}
            onChange={(v) => {
              setView(v)
              setOffset(0)
            }}
          />
        </div>
        {list.isError && list.data && <Alert>{errorMessage(list.error)}</Alert>}
        {list.isPending ? (
          <SkeletonRows rows={6} />
        ) : list.data === undefined ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
        ) : list.data.items.length === 0 ? (
          <EmptyState
            icon={<IconReceipt size={22} />}
            title={q ? `"${q}" bo'yicha buyurtma topilmadi` : "Hali buyurtma yo'q"}
            hint={
              q
                ? "Raqam, mijoz ismi yoki telefonni tekshirib ko'ring"
                : "Birinchi sotuvdan keyin buyurtmalar shu yerda ko'rinadi"
            }
          />
        ) : (
          <ul
            aria-label="Buyurtmalar"
            aria-busy={list.isFetching || undefined}
            className="divide-y divide-line-soft overflow-hidden rounded-lg border border-line bg-surface"
          >
            {list.data.items.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-current={selected === o.id || undefined}
                  onClick={() => setSelected(o.id)}
                  disabled={busy}
                  className="flex w-full flex-col gap-1.5 border-l-2 border-transparent px-3 py-3 text-left text-sm hover:bg-paper focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat disabled:opacity-60 aria-[current]:border-coat aria-[current]:bg-coat-soft"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold text-ink">{o.number}</span>
                    <span className="font-semibold text-ink tabular-nums">{formatMoney(o.amount_total)}</span>
                  </span>
                  <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="min-w-0 truncate text-muted">
                      {o.customer_name ?? 'Mijozsiz'} · {formatDateTimeShort(o.created_at)}
                    </span>
                    <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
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
          <EmptyState
            icon={<IconReceipt size={22} />}
            title="Buyurtma tanlanmagan"
            hint="Ro'yxatdan buyurtmani tanlang: qolgan summani to'lash, topshirish, qaytarish yoki bekor qilish shu yerda."
          />
        )}
      </section>
    </div>
  )
}
