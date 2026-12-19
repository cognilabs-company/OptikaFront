import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { checkoutKey } from '@/api/pos'
import type { Order, Register, Session } from '@/api/types'
import { IconClock, IconReceipt, IconRegister, IconUsers, IconWallet } from '@/components/icons'
import { TAB_BAR, TabButton } from '@/components/Tabs'
import { useCart, type CartLine } from '@/features/pos/cartStore'
import { normalizeAmount, PCT, sumQtys, toInputDecimal } from '@/lib/money'
import { OrdersView } from '@/features/pos/OrdersView'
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

export function PosWorkspace({ register, session }: { register: Register; session: Session }) {
  const [tab, setTab] = useState<Tab>('sale')
  const [ordersSeed, setOrdersSeed] = useState<{ key: number; q: string }>({ key: 0, q: '' })
  const bind = useCart((s) => s.bind)
  const bound = useCart((s) => s.sessionId === session.id)
  const loadLines = useCart((s) => s.loadLines)
  // a payment or refund in flight keeps its tab open: its result is shown there
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  // the cart belongs to one session (external store); until bound, nothing renders the other session's cart
  useEffect(() => bind(session.id), [bind, session.id])
  if (!bound) return null

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (busy || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    const i = TABS.findIndex((t) => t.id === tab)
    const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]
    if (!next) return
    setTab(next.id)
    document.getElementById(`pos-tab-${next.id}`)?.focus()
  }

  const openCustomerOrders = (q: string) => {
    setOrdersSeed((s) => ({ key: s.key + 1, q }))
    setTab('orders')
  }

  const resellOrder = (o: Order) => {
    const merged: CartLine[] = []
    for (const l of o.lines) {
      const qty = normalizeAmount(toInputDecimal(l.qty, '1'))
      const rawPct = normalizeAmount(toInputDecimal(l.discount_pct, '0'))
      const discount = PCT.test(rawPct) ? rawPct : Number(rawPct).toFixed(2).replace(/\.?0+$/, '')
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
        discount,
      })
    }
    loadLines(merged, {
      doctorId: o.doctor_id,
      masterId: o.master_id,
      diagnosis: o.diagnosis_type,
      note: o.note ?? '',
      expectedDate: o.expected_date ?? '',
    })
    setTab('sale')
  }

  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:gap-3">
      <div className={`${TAB_BAR} shrink-0 overflow-x-auto`} role="tablist" aria-label="Kassa bo'limlari" onKeyDown={onKeyDown}>
        {TABS.map((t) => (
          <TabButton
            key={t.id}
            id={`pos-tab-${t.id}`}
            icon={t.icon}
            selected={tab === t.id}
            aria-controls={`pos-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            disabled={busy && tab !== t.id}
          >
            {t.label}
            {t.id === 'session' && ` · ${session.number}`}
          </TabButton>
        ))}
      </div>
      <div
        id="pos-panel-sale"
        role="tabpanel"
        aria-labelledby="pos-tab-sale"
        hidden={tab !== 'sale'}
        className="lg:min-h-0 lg:flex-1"
      >
        <SaleView register={register} session={session} active={tab === 'sale'} />
      </div>
      <div
        id="pos-panel-orders"
        role="tabpanel"
        aria-labelledby="pos-tab-orders"
        hidden={tab !== 'orders'}
        className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        {tab === 'orders' && (
          <OrdersView
            key={ordersSeed.key}
            register={register}
            session={session}
            initialQuery={ordersSeed.q}
            onResell={resellOrder}
          />
        )}
      </div>
      <div
        id="pos-panel-payments"
        role="tabpanel"
        aria-labelledby="pos-tab-payments"
        hidden={tab !== 'payments'}
        className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        {tab === 'payments' && <PosPaymentsTab register={register} />}
      </div>
      <div
        id="pos-panel-session"
        role="tabpanel"
        aria-labelledby="pos-tab-session"
        hidden={tab !== 'session'}
        className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        {tab === 'session' && <SessionView register={register} session={session} />}
      </div>
      <div
        id="pos-panel-customers"
        role="tabpanel"
        aria-labelledby="pos-tab-customers"
        hidden={tab !== 'customers'}
        className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
      >
        {tab === 'customers' && <PosCustomersTab register={register} onSelectCustomer={openCustomerOrders} />}
      </div>
    </div>
  )
}
