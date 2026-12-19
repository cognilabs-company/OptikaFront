import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { checkoutKey } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { IconClock, IconReceipt, IconRegister } from '@/components/icons'
import { TAB_BAR, TabButton } from '@/components/Tabs'
import { useCart } from '@/features/pos/cartStore'
import { OrdersView } from '@/features/pos/OrdersView'
import { SaleView } from '@/features/pos/SaleView'
import { SessionView } from '@/features/pos/SessionView'

const TABS = [
  { id: 'sale', label: 'Sotuv', icon: IconRegister },
  { id: 'orders', label: 'Buyurtmalar', icon: IconReceipt },
  { id: 'session', label: 'Smena', icon: IconClock },
] as const
type Tab = (typeof TABS)[number]['id']

export function PosWorkspace({ register, session }: { register: Register; session: Session }) {
  const [tab, setTab] = useState<Tab>('sale')
  const bind = useCart((s) => s.bind)
  const bound = useCart((s) => s.sessionId === session.id)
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

  return (
    <div className="flex flex-col gap-4 lg:min-h-0 lg:flex-1 lg:gap-3">
      <div className={`${TAB_BAR} shrink-0`} role="tablist" aria-label="Kassa bo'limlari" onKeyDown={onKeyDown}>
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
        {tab === 'orders' && <OrdersView register={register} session={session} />}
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
    </div>
  )
}
