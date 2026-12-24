import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useSessionOrders } from '@/api/pos'
import type { Order, PayMethod } from '@/api/types'
import { IconReceipt } from '@/components/icons'
import { Badge, Button, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { orderStateLabel, orderStateTone, PAYMENT_KIND } from '@/features/pos/orderLabels'
import { formatDateTimeShort, formatMoney, formatQty } from '@/lib/format'

import { TgScreen } from '../TgScreen'
import { useTgPos } from './useTgPos'

/** The shift's sales: after a dropped connection the cashier sees here whether the money was taken. */
export function TgSales() {
  const { register, session } = useTgPos()
  const orders = useSessionOrders(session.id)
  const [openId, setOpenId] = useState<string | null>(null)
  const items = orders.data?.filter((o) => o.status !== 'draft')
  return (
    <TgScreen
      title="Shu smenadagi sotuvlar"
      subtitle={`${register.name} · ${session.number}`}
      refreshing={orders.isFetching && !orders.isFetchingNextPage}
      onRefresh={() => void orders.refetch()}
    >
      {orders.isPending ? (
        <SkeletonRows rows={6} />
      ) : !items ? (
        <ErrorState message={errorMessage(orders.error)} onRetry={() => void orders.refetch()} />
      ) : items.length === 0 && !orders.hasNextPage ? (
        <EmptyState icon={<IconReceipt size={22} />} title="Hali sotuv yo'q" hint="Kompyuterdagi va telefondagi sotuvlar shu yerda chiqadi" />
      ) : (
        <>
          <ul className="flex flex-col gap-2" aria-label="Sotuvlar">
            {items.map((o) => (
              <Row key={o.id} order={o} methods={register.methods} open={o.id === openId} onToggle={() => setOpenId(o.id === openId ? null : o.id)} />
            ))}
          </ul>
          {orders.hasNextPage && (
            <Button variant="secondary" size="lg" loading={orders.isFetchingNextPage} onClick={() => void orders.fetchNextPage()}>
              Yana yuklash
            </Button>
          )}
        </>
      )}
    </TgScreen>
  )
}

function Row({
  order: o,
  methods,
  open,
  onToggle,
}: {
  order: Order
  methods: PayMethod[]
  open: boolean
  onToggle: () => void
}) {
  return (
    <li className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full touch-manipulation items-start justify-between gap-3 p-3.5 text-left transition-colors active:bg-line-soft"
      >
        <span className="min-w-0">
          <span className="block truncate font-medium text-ink">{o.customer_name || o.lines[0]?.variant_name}</span>
          <span className="flex flex-wrap gap-x-2 text-xs text-muted tabular-nums">
            <span className="whitespace-nowrap">{formatDateTimeShort(o.created_at)}</span>
            <span className="whitespace-nowrap">{o.number}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <strong className="font-semibold whitespace-nowrap text-ink tabular-nums">{formatMoney(o.amount_total)}</strong>
          <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
        </span>
      </button>
      {open && (
        <dl className="flex flex-col gap-1.5 border-t border-line-soft bg-paper px-3.5 py-3 text-sm tabular-nums">
          {o.lines.map((l) => (
            <Line key={l.id} label={`${l.variant_name ?? ''}\u00a0×\u00a0${formatQty(l.qty)}`} value={l.subtotal} />
          ))}
          {o.payments.map((p) => (
            <Line key={p.id} label={`${PAYMENT_KIND[p.kind]}: ${methods.find((m) => m.id === p.method_id)?.name ?? ''}`} value={p.amount} strong />
          ))}
        </dl>
      )}
    </li>
  )
}

function Line({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-semibold text-ink' : 'text-muted'}`}>
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="shrink-0">{formatMoney(value)}</dd>
    </div>
  )
}
