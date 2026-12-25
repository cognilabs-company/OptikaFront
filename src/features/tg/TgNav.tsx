import { NavLink } from 'react-router-dom'

import { sellCards, type TgMe } from '@/api/tg'
import { IconCart, IconClock, IconReceipt, IconRegister, IconWallet, IconWrench } from '@/components/icons'

/** The fixed bar at the bottom: only what this employee does. One place to go = no bar. */
export function TgNav({ me, waiting = 0 }: { me: TgMe; waiting?: number }) {
  const items = [
    ...(me.is_master ? [{ to: '/tg-staff', label: 'Ishlar', icon: IconWrench, count: 0 }] : []),
    ...(sellCards(me).length > 0
      ? [
          { to: '/tg-staff/pos', label: 'Sotuv', icon: IconCart, count: 0 },
          { to: '/tg-staff/pos/held', label: 'Kutishda', icon: IconClock, count: waiting },
          { to: '/tg-staff/pos/sales', label: 'Sotuvlar', icon: IconReceipt, count: 0 },
          { to: '/tg-staff/pos/shift', label: 'Smena', icon: IconRegister, count: 0 },
        ]
      : []),
    { to: '/tg-staff/balance', label: 'Balans', icon: IconWallet, count: 0 },
  ]
  if (items.length < 2) return null
  return (
    <nav
      aria-label="Bo'limlar"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[var(--tg-safe-area-inset-bottom,0px)]"
    >
      <div className="mx-auto flex max-w-xl">
        {items.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end
            className={({ isActive }) =>
              `flex h-14 flex-1 touch-manipulation flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors select-none active:bg-line-soft focus-visible:-outline-offset-2 ${isActive ? 'text-coat-strong' : 'text-muted'}`
            }
          >
            <span className="relative">
              <n.icon size={21} />
              {n.count > 0 && (
                <span className="absolute -top-1.5 left-3.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-none font-bold text-on-coat tabular-nums">
                  {n.count}
                </span>
              )}
            </span>
            {n.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
