import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { api } from '@/api/client'
import { checkoutKey, type OrderFilter } from '@/api/pos'
import type { Customer, Order, Page, Register, Session } from '@/api/types'
import { IconClock, IconMonitor, IconPrinter, IconReceipt, IconRegister, IconUsers, IconWallet } from '@/components/icons'
import { TAB_BAR, TabButton } from '@/components/Tabs'
import { useCart, type CartLine } from '@/features/pos/cartStore'
import { openCustomerDisplayWindow } from '@/features/pos/customerDisplayChannel'
import { useCustomerDisplaySync } from '@/features/pos/useCustomerDisplaySync'
import { fromTiyin, lineTotal, normalizeAmount, sumQtys, toInputDecimal, toMilli, toTiyin } from '@/lib/money'
import { usePrintAgentStatus } from '@/lib/receiptPrinter'
import { toast } from '@/lib/toast'
import { useUi } from '@/stores/ui'
import { OrdersView } from '@/features/pos/OrdersView'
import { HeldCartsButton } from '@/features/pos/HeldCarts'
import { PosShortcutsButton } from '@/features/pos/PosShortcutsButton'
import { PosCustomersTab } from '@/features/pos/PosCustomersTab'
import { PosPaymentsTab } from '@/features/pos/PosPaymentsTab'
import { SaleView } from '@/features/pos/SaleView'
import { SessionView } from '@/features/pos/SessionView'

const TABS = [
  { id: 'sale', label: 'Sotuv', icon: IconRegister },
  { id: 'orders', label: 'Buyurtmalar', icon: IconReceipt },
  { id: 'payments', label: "To'lovlar", icon: IconWallet },
  { id: 'session', label: 'Smenalar', icon: IconClock },
  { id: 'customers', label: 'Mijozlar', icon: IconUsers },
] as const
type Tab = (typeof TABS)[number]['id']

export function PosWorkspace({
  register,
  session,
  headerBadge,
}: {
  register: Register
  session: Session
  headerBadge?: ReactNode
}) {
  const posMode = useUi((s) => s.posMode)
  const [tab, setTab] = useState<Tab>('sale')
  const [ordersSeed, setOrdersSeed] = useState<{
    key: number
    customer: { id: string; name: string } | null
    view: OrderFilter['view']
    payOrderId?: string // open at the payment of this order
  }>({ key: 0, customer: null, view: 'all' })
  const bind = useCart((s) => s.bind)
  const bound = useCart((s) => s.sessionId === session.id)
  const loadLines = useCart((s) => s.loadLines)
  const displayLive = useCustomerDisplaySync(register)
  // a payment or refund in flight keeps its tab open: its result is shown there
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  // the cart belongs to one session (external store); until bound, nothing renders the other session's cart
  useEffect(() => bind(session.id), [bind, session.id])
  if (!bound) return null

  const goTo = (next: Tab) => {
    if (ordersSeed.payOrderId) setOrdersSeed((s) => ({ key: s.key, customer: s.customer, view: s.view }))
    setTab(next)
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (busy || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    const i = TABS.findIndex((t) => t.id === tab)
    const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]
    if (!next) return
    goTo(next.id)
    document.getElementById(`pos-tab-${next.id}`)?.focus()
  }

  const openCustomerOrders = (customer: { id: string; name: string; view?: OrderFilter['view'] }) => {
    if (customer.view) {
      setOrdersSeed((s) => ({ key: s.key + 1, customer: { id: customer.id, name: customer.name }, view: customer.view ?? 'all' }))
      setTab('orders')
      return
    }
    void api
      .get<Page<Order>>('/pos/orders', {
        params: { branch_id: register.branch_id, customer_id: customer.id, preorder: true, limit: 20 },
      })
      .then((r) => {
        const hasOpen = r.data.items.some((o) => o.status === 'preorder_open' || o.status === 'preorder_ready')
        setOrdersSeed((s) => ({
          key: s.key + 1,
          customer: { id: customer.id, name: customer.name },
          view: hasOpen ? 'preorders' : 'all',
        }))
        setTab('orders')
      })
      .catch(() => {
        setOrdersSeed((s) => ({ key: s.key + 1, customer: { id: customer.id, name: customer.name }, view: 'all' }))
        setTab('orders')
      })
  }

  const payOrder = (orderId: string) => {
    setOrdersSeed((s) => ({ key: s.key + 1, customer: null, view: 'all', payOrderId: orderId }))
    setTab('orders')
  }

  const resellOrder = (o: Order, refundedLines: { line_id: string; qty: string }[]) => {
    const merged: CartLine[] = []
    const discounts = new Map<string, bigint>()
    for (const rl of refundedLines) {
      const l = o.lines.find((item) => item.id === rl.line_id)
      if (!l) continue
      const qty = normalizeAmount(toInputDecimal(rl.qty, '1'))
      const orderQtyMilli = toMilli(l.qty)
      const refundQtyMilli = toMilli(qty)
      const orderGross = lineTotal(l.list_price, l.qty, '0')
      const orderNet = toTiyin(l.subtotal)
      const orderDiscount = orderGross > orderNet ? orderGross - orderNet : 0n
      const scaledDiscount =
        orderQtyMilli > 0n
          ? (orderDiscount * refundQtyMilli + orderQtyMilli / 2n) / orderQtyMilli
          : 0n
      discounts.set(l.variant_id, (discounts.get(l.variant_id) ?? 0n) + scaledDiscount)
      const existing = merged.find((x) => x.key === l.variant_id)
      if (existing) {
        existing.qty = sumQtys([existing.qty, qty])
        continue
      }
      merged.push({
        key: l.variant_id,
        variant: {
          id: l.variant_id,
          name: l.variant_name ?? 'Mahsulot',
          combination: '',
          barcode: null,
          price: normalizeAmount(toInputDecimal(l.list_price, '0')),
          uom: null,
        },
        qty,
        discountBy: 'pct',
        discount: '0',
      })
    }
    for (const line of merged) {
      const off = discounts.get(line.key) ?? 0n
      if (off > 0n) {
        line.discountBy = 'amount'
        line.discount = fromTiyin(off).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
      }
    }
    const load = (customer: Customer | null) => {
      if (useCart.getState().sessionId !== session.id) return // the shift was closed meanwhile
      loadLines(merged, {
        customer,
        sellerId: o.seller_id,
        doctorId: o.doctor_id,
        masterId: o.master_id,
        diagnosis: o.diagnosis_type,
        note: o.note ?? '',
        expectedDate: o.expected_date ?? '',
      })
      setTab('sale')
    }
    if (!o.customer_id) {
      load(null)
      return
    }
    // the customer comes with the goods: added later, it would make a draft the cashier has just saved stale
    api
      .get<Customer>(`/customers/${o.customer_id}`, { timeout: 5_000 })
      .then(({ data }) => load(data))
      .catch(() => {
        load(null)
        toast.warning("Mijozni yuklab bo'lmadi — qayta tanlang")
      })
  }

  return (
    <div className="flex flex-col gap-2 md:min-h-0 md:flex-1">
      {posMode ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-surface p-1 shadow-card">
          <div
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="tablist"
            aria-label="Kassa bo'limlari"
            onKeyDown={onKeyDown}
          >
            {TABS.map((t) => {
              const Icon = t.icon
              const selected = tab === t.id
              return (
                <button
                  key={t.id}
                  id={`pos-tab-${t.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`pos-panel-${t.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => goTo(t.id)}
                  disabled={busy && !selected}
                  className={`inline-flex h-9 shrink-0 touch-manipulation items-center gap-1.5 rounded-md px-2 text-sm font-semibold whitespace-nowrap xl:px-3 transition-[transform,background-color,color] select-none active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat disabled:opacity-50 ${
                    selected
                      ? 'bg-coat text-on-coat shadow-card'
                      : 'text-muted hover:bg-line-soft hover:text-ink'
                  }`}
                >
                  {/* a small monoblock (1024): the five names must all fit, so the icons give way */}
                  <Icon size={16} className="hidden xl:block" />
                  {t.label}
                </button>
              )
            })}
          </div>
          <div className="flex shrink-0 items-center gap-2 pr-1">
            <PrintAgentStatusButton />
            <CustomerDisplayLaunchButton live={displayLive} />
            <HeldCartsButton register={register} session={session} onResumed={() => setTab('sale')} compact />
            <PosShortcutsButton />
            {headerBadge && <div className="hidden shrink-0 items-center sm:flex">{headerBadge}</div>}
          </div>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-2">
          <div className={`${TAB_BAR} min-w-0 flex-1 overflow-x-auto max-xl:[&_svg]:hidden`} role="tablist" aria-label="Kassa bo'limlari" onKeyDown={onKeyDown}>
            {TABS.map((t) => (
              <TabButton
                key={t.id}
                id={`pos-tab-${t.id}`}
                icon={t.icon}
                selected={tab === t.id}
                aria-controls={`pos-panel-${t.id}`}
                tabIndex={tab === t.id ? 0 : -1}
                onClick={() => goTo(t.id)}
                disabled={busy && tab !== t.id}
              >
                {t.label}
                {/* the number is in the page header too: on narrower screens the tabs need the room */}
                {t.id === 'session' && <span className="hidden 2xl:inline"> · {session.number}</span>}
              </TabButton>
            ))}
          </div>
          <PrintAgentStatusButton />
          <CustomerDisplayLaunchButton live={displayLive} />
          <HeldCartsButton register={register} session={session} onResumed={() => setTab('sale')} compact />
          <PosShortcutsButton />
        </div>
      )}
      <div
        id="pos-panel-sale"
        role="tabpanel"
        aria-labelledby="pos-tab-sale"
        hidden={tab !== 'sale'}
        className={posMode ? 'md:min-h-0 md:flex-1' : 'lg:min-h-0 lg:flex-1'}
      >
        <SaleView register={register} session={session} active={tab === 'sale'} onOpenOrders={openCustomerOrders} />
      </div>
      <div
        id="pos-panel-orders"
        role="tabpanel"
        aria-labelledby="pos-tab-orders"
        hidden={tab !== 'orders'}
        className={posMode ? 'md:min-h-0 md:flex-1 md:overflow-y-auto' : 'lg:min-h-0 lg:flex-1 lg:overflow-y-auto'}
      >
        {tab === 'orders' && (
          <OrdersView
            key={ordersSeed.key}
            register={register}
            session={session}
            initialCustomer={ordersSeed.customer}
            initialView={ordersSeed.view}
            payOrderId={ordersSeed.payOrderId}
            onResell={resellOrder}
            onGoToSale={() => setTab('sale')}
          />
        )}
      </div>
      <div
        id="pos-panel-payments"
        role="tabpanel"
        aria-labelledby="pos-tab-payments"
        hidden={tab !== 'payments'}
        className={posMode ? 'md:min-h-0 md:flex-1 md:overflow-y-auto' : 'lg:min-h-0 lg:flex-1 lg:overflow-y-auto'}
      >
        {tab === 'payments' && <PosPaymentsTab register={register} />}
      </div>
      <div
        id="pos-panel-session"
        role="tabpanel"
        aria-labelledby="pos-tab-session"
        hidden={tab !== 'session'}
        className={posMode ? 'md:min-h-0 md:flex-1 md:overflow-y-auto' : 'lg:min-h-0 lg:flex-1 lg:overflow-y-auto'}
      >
        {tab === 'session' && <SessionView register={register} session={session} onPay={payOrder} onGoToSale={() => setTab('sale')} />}
      </div>
      <div
        id="pos-panel-customers"
        role="tabpanel"
        aria-labelledby="pos-tab-customers"
        hidden={tab !== 'customers'}
        className={posMode ? 'md:min-h-0 md:flex-1 md:overflow-y-auto' : 'lg:min-h-0 lg:flex-1 lg:overflow-y-auto'}
      >
        {tab === 'customers' && <PosCustomersTab register={register} onSelectCustomer={openCustomerOrders} />}
      </div>
    </div>
  )
}

function PrintAgentStatusButton() {
  const status = usePrintAgentStatus()
  const ok = status.data?.ok === true
  const errText = status.data?.error ?? null
  const checking = status.isFetching

  const label = ok
    ? 'Printer tayyor — qayta tekshirish'
    : errText
      ? `Printer: ${errText} — qayta tekshirish`
      : 'Print agent topilmadi (chek brauzerda ochiladi) — qayta tekshirish'

  return (
    <button
      type="button"
      disabled={checking}
      onClick={() => {
        void status.refetch().then((res) => {
          if (res.data?.ok) toast.success('Printer tayyor')
          else if (res.data?.error) toast.error(`Printer: ${res.data.error}`)
          else toast.info('Print agent topilmadi — chek brauzerda ochiladi')
        })
      }}
      title={label}
      aria-label={label}
      className={`inline-flex h-9 shrink-0 touch-manipulation items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat disabled:opacity-70 ${
        ok
          ? 'border-ok/40 bg-ok-soft text-ok hover:bg-ok-soft/80'
          : errText
            ? 'border-danger-line bg-danger-soft text-danger hover:bg-danger-soft/80'
            : 'border-line bg-surface text-muted hover:border-field hover:text-ink'
      }`}
    >
      <IconPrinter size={15} />
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full ${
          checking ? 'animate-pulse bg-muted' : ok ? 'bg-ok' : errText ? 'bg-danger' : 'bg-field'
        }`}
      />
    </button>
  )
}

function CustomerDisplayLaunchButton({ live }: { live: boolean }) {
  return (
    <button
      type="button"
      onClick={() => {
        const win = openCustomerDisplayWindow()
        if (!win) {
          toast.warning("Brauzer yangi oynani blokladi — ruxsat bering yoki /pos/display manzilini oching")
        }
      }}
      title="Ikkinchi ekranda mijoz oynasini ochish (F11 — to'liq ekran)"
      aria-label={live ? "Mijoz ekrani (ulangan)" : "Mijoz ekranini ochish"}
      className={`inline-flex h-9 shrink-0 touch-manipulation items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat ${
        live
          ? 'border-ok/40 bg-ok-soft text-ok hover:bg-ok-soft/80'
          : 'border-line bg-surface text-muted hover:border-field hover:text-ink'
      }`}
    >
      <IconMonitor size={15} />
      <span className="hidden xl:inline">Mijoz ekrani</span>
      {live && <span className="size-1.5 rounded-full bg-ok" aria-hidden="true" />}
    </button>
  )
}
