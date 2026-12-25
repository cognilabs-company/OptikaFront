import { useSearchParams } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { type OrderFeed, useOrderFeed } from '@/api/pos'
import type { Order } from '@/api/types'
import { IconChevronRight, IconClose, IconReceipt, IconSearch } from '@/components/icons'
import { Segmented } from '@/components/Segmented'
import { Badge, Button, EmptyState, ErrorState, FIELD, SkeletonRows } from '@/components/ui'
import { orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { formatDateTimeShort, formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'
import { useDebounce } from '@/lib/useDebounce'

import { TgScreen } from '../TgScreen'
import { TgDebts } from './TgDebts'
import { TgOrder } from './TgOrder'
import { usePosRefresh, useTgPos } from './useTgPos'

const VIEWS = [
  { id: 'shift', label: 'Shu smena' },
  { id: 'preorders', label: 'Depozit' },
  { id: 'debts', label: 'Nasiya' },
] as const
type View = (typeof VIEWS)[number]['id']

/**
 * What was sold and what is still owed: this shift's sales (after a dropped connection the cashier sees here whether
 * the money was taken), pre-orders to hand over, debts to take. The view, the search and the open order live in the
 * address, so coming back from an order or its payment shows the same list.
 */
export function TgSales() {
  const { register, session } = useTgPos()
  const [params, setParams] = useSearchParams()
  const refresh = usePosRefresh()
  const view: View = VIEWS.find((v) => v.id === params.get('view'))?.id ?? 'shift'
  const text = params.get('q') ?? ''
  const typed = useDebounce(text.trim(), 300)
  const q = typed.length >= 2 ? typed : ''
  const orderId = params.get('id')
  const set = (key: 'view' | 'q' | 'id', value: string | null) =>
    setParams(
      (p) => {
        if (value) p.set(key, value)
        else p.delete(key)
        return p
      },
      { replace: true },
    )

  if (orderId) return <TgOrder key={orderId} id={orderId} onBack={() => set('id', null)} />
  const onOpen = (id: string) => set('id', id)
  const branch = { branch_id: register.branch_id, q: q || undefined }
  return (
    <TgScreen title="Sotuvlar" subtitle={`${register.name} · ${session.number}`} {...refresh}>
      <Segmented legend="Ro'yxat" name="tg-sales-view" size="md" fullWidth value={view} onChange={(v) => set('view', v)} options={VIEWS} />
      <Search
        text={text}
        label={view === 'debts' ? 'Mijoz ismi yoki telefoni' : 'Mijoz, telefon yoki chek raqami'}
        onText={(t) => set('q', t)}
      />
      {view === 'debts' ? (
        <TgDebts q={q} />
      ) : view === 'preorders' ? (
        <>
          <Orders onOpen={onOpen} title="Tayyor" filter={{ ...branch, status: 'preorder_ready' }} empty="Tayyor buyurtma yo'q" />
          <Orders onOpen={onOpen} title="Kutilmoqda" filter={{ ...branch, status: 'preorder_open' }} empty="Kutilayotgan buyurtma yo'q" />
        </>
      ) : q ? (
        <Orders onOpen={onOpen} title="Barcha smenalardan" filter={branch} empty="Sotuv topilmadi" />
      ) : (
        <Orders onOpen={onOpen} filter={{ session_id: session.id }} empty="Hali sotuv yo'q" />
      )}
    </TgScreen>
  )
}

function Search({ text, label, onText }: { text: string; label: string; onText: (t: string) => void }) {
  return (
    <div className="relative">
      <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
      <input
        type="text"
        enterKeyHint="search"
        aria-label={label}
        placeholder={label}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={text}
        onChange={(e) => onText(e.target.value)}
        className={`${FIELD} h-12 pl-10 text-base ${text ? 'pr-12' : ''}`}
      />
      {text && (
        <button
          type="button"
          aria-label="Qidiruvni tozalash"
          onClick={() => onText('')}
          className="absolute top-1/2 right-0.5 flex size-11 -translate-y-1/2 touch-manipulation items-center justify-center text-muted"
        >
          <IconClose size={18} />
        </button>
      )}
    </div>
  )
}

function Orders({
  filter,
  title,
  empty,
  onOpen,
}: {
  filter: OrderFeed
  title?: string
  empty: string
  onOpen: (id: string) => void
}) {
  const orders = useOrderFeed(filter)
  const items = orders.data?.filter((o) => o.status !== 'draft') // the unpaid ones are under "Kutishda"
  return (
    <section className="flex flex-col gap-2">
      {title && <h2 className="text-sm font-semibold text-muted">{title}</h2>}
      {orders.isPending ? (
        <SkeletonRows rows={4} />
      ) : !items ? (
        <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />
      ) : items.length === 0 && !orders.hasNextPage ? (
        title ? (
          <p className="text-sm text-muted">{empty}</p>
        ) : (
          <EmptyState icon={<IconReceipt size={22} />} title={empty} hint="Kompyuterdagi va telefondagi sotuvlar shu yerda chiqadi" />
        )
      ) : (
        <>
          <ul className="flex flex-col gap-2" aria-label={title ?? 'Sotuvlar'}>
            {items.map((o) => (
              <Row key={o.id} order={o} onOpen={() => onOpen(o.id)} />
            ))}
          </ul>
          {orders.hasNextPage && (
            <Button variant="secondary" size="lg" loading={orders.isFetchingNextPage} onClick={() => void orders.fetchNextPage()}>
              Yana yuklash
            </Button>
          )}
        </>
      )}
    </section>
  )
}

function Row({ order: o, onOpen }: { order: Order; onOpen: () => void }) {
  const pre = o.status === 'preorder_open' || o.status === 'preorder_ready'
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full touch-manipulation items-center gap-2 rounded-lg border border-line bg-surface p-3.5 text-left shadow-card transition-colors active:bg-line-soft"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate font-medium text-ink">{o.customer_name || o.lines[0]?.variant_name}</span>
            <strong className="font-semibold whitespace-nowrap text-ink tabular-nums">{formatMoney(o.amount_total)}</strong>
          </span>
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted tabular-nums">
            <span className="whitespace-nowrap">
              {formatDateTimeShort(o.created_at)} · {o.number}
            </span>
            {pre ? (
              <span className="whitespace-nowrap">qoldi {formatMoney(toTiyin(o.amount_total) - toTiyin(o.deposit_total))}</span>
            ) : (
              <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
            )}
          </span>
        </span>
        <IconChevronRight size={18} className="shrink-0 text-muted" />
      </button>
    </li>
  )
}
