import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { ORDERS_PAGE, checkoutKey, useOrders } from '@/api/pos'
import type { OrderFilter } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { Pager } from '@/components/Pager'
import { Popover } from '@/components/Popover'
import { Select } from '@/components/Select'
import { IconChevronDown, IconClock, IconReceipt, IconSearch, IconUsers, IconWallet, IconWrench } from '@/components/icons'
import { Alert, Badge, EmptyState, ErrorState, FIELD, LABEL, SkeletonRows } from '@/components/ui'
import { OrderDetail } from '@/features/pos/OrderDetail'
import { Segmented } from '@/components/Segmented'
import { orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { monthStart, todayIso, weekStart } from '@/lib/dates'
import { formatDateTimeShort, formatMoney } from '@/lib/format'
import { useDebounce } from '@/lib/useDebounce'

const VIEWS: { id: OrderFilter['view']; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'preorders', label: 'Oldindan buyurtmalar' },
]

type PeriodKey = 'all' | 'today' | 'week' | 'month'
const PERIODS: { id: PeriodKey; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'today', label: 'Bugun' },
  { id: 'week', label: 'Shu hafta' },
  { id: 'month', label: 'Shu oy' },
]

const QUICK_LINKS = [
  { to: '/sales/sessions', label: 'Sessiyalar', icon: IconClock },
  { to: '/sales/payments', label: "To'lovlar", icon: IconWallet },
  { to: '/workshop', label: 'Ustaxona', icon: IconWrench },
  { to: '/customers', label: 'Mijozlar', icon: IconUsers },
] as const

function QuickSectionsMenu() {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!triggerRef.current?.contains(t) && !panelRef.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="ml-auto shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-10 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-sm font-medium text-ink transition-colors hover:border-field hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
      >
        <span>Bo'limlar</span>
        <IconChevronDown size={16} className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <Popover anchor={triggerRef} panelRef={panelRef} open={open} align="end" minWidth={200}>
        <nav aria-label="Buyurtmalar bo'limlari" className="flex flex-col p-1">
          {QUICK_LINKS.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setOpen(false)}
                className="flex min-h-10 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-ink transition-colors hover:bg-coat-soft hover:text-coat-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat"
              >
                <Icon size={16} className="text-coat" />
                <span>{item.label}</span>
              </Link>
            )
          })}
        </nav>
      </Popover>
    </div>
  )
}

function periodRange(p: PeriodKey): { dateFrom?: string; dateTo?: string } {
  if (p === 'all') return {}
  const today = todayIso()
  if (p === 'today') return { dateFrom: today, dateTo: today }
  if (p === 'week') return { dateFrom: weekStart(today), dateTo: today }
  return { dateFrom: monthStart(today), dateTo: today }
}

/** Orders after the sale: find one (number, customer, phone), then pay the rest, hand over, refund or cancel. */
export function OrdersView({ register, session }: { register: Register; session: Session }) {
  const id = useId()
  const [text, setText] = useState('')
  const q = useDebounce(text.trim(), 300)
  // while money moves for the open order, it stays open (its result and receipt link must not be lost)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  const [view, setView] = useState<OrderFilter['view']>('all')
  const [period, setPeriod] = useState<PeriodKey>('all')
  const [methodId, setMethodId] = useState('')
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const range = periodRange(period)
  const list = useOrders({
    branchId: register.branch_id,
    q,
    view,
    ...range,
    methodId: methodId || undefined,
    offset,
  })

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <section aria-labelledby={`${id}-h`} className="flex min-w-0 flex-col gap-3">
        <h2 id={`${id}-h`} className="sr-only">
          Buyurtmalar ro'yxati
        </h2>
        <div className="flex flex-col gap-2.5">
          <div className="flex items-end gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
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
            <QuickSectionsMenu />
          </div>
          <div className="flex flex-wrap items-end gap-2">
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
            <Select
              label="To'lov turi"
              value={methodId}
              onChange={(v) => {
                setMethodId(v)
                setOffset(0)
              }}
              options={[
                { value: '', label: 'Hammasi' },
                ...register.methods.map((m) => ({ value: m.id, label: m.name })),
              ]}
              className="min-w-36 flex-1"
            />
          </div>
          <div className="max-w-full overflow-x-auto">
            <Segmented
              legend="Davr"
              name={`${id}-period`}
              options={PERIODS}
              value={period}
              onChange={(p) => {
                setPeriod(p)
                setOffset(0)
              }}
            />
          </div>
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
                    <span className="flex shrink-0 items-center gap-1.5">
                      {o.note && (
                        <Badge tone="neutral" >
                          Izoh
                        </Badge>
                      )}
                      <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
                    </span>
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
