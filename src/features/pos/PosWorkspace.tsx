import { useIsMutating } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { checkoutKey } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { useCart } from '@/features/pos/cartStore'
import { OrdersView } from '@/features/pos/OrdersView'
import { SaleView } from '@/features/pos/SaleView'
import { SessionView } from '@/features/pos/SessionView'

const TABS = [
  { id: 'sale', label: 'Sotuv' },
  { id: 'orders', label: 'Buyurtmalar' },
  { id: 'session', label: 'Smena' },
] as const
type Tab = (typeof TABS)[number]['id']

export function PosWorkspace({ register, session }: { register: Register; session: Session }) {
  const [tab, setTab] = useState<Tab>('sale')
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ sale: null, orders: null, session: null })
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
    tabRefs.current[next.id]?.focus()
  }

  return (
    <div className="flex flex-col">
      <div
        className="flex items-center gap-1 border-b border-line bg-surface px-4"
        role="tablist"
        aria-label="Kassa bo'limlari"
        onKeyDown={onKeyDown}
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el
            }}
            id={`pos-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`pos-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            disabled={busy && tab !== t.id}
            className={`border-b-2 px-3 py-2.5 text-sm ${tab === t.id ? 'border-coat font-medium text-coat-strong' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {t.label}
            {t.id === 'session' && ` · ${session.number}`}
          </button>
        ))}
      </div>
      <div id="pos-panel-sale" role="tabpanel" aria-labelledby="pos-tab-sale" hidden={tab !== 'sale'}>
        <SaleView register={register} session={session} active={tab === 'sale'} />
      </div>
      <div id="pos-panel-orders" role="tabpanel" aria-labelledby="pos-tab-orders" hidden={tab !== 'orders'}>
        {tab === 'orders' && <OrdersView register={register} session={session} />}
      </div>
      <div id="pos-panel-session" role="tabpanel" aria-labelledby="pos-tab-session" hidden={tab !== 'session'}>
        {tab === 'session' && <SessionView register={register} session={session} />}
      </div>
    </div>
  )
}
