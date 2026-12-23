import { useEffect, useRef } from 'react'
import { NavLink, matchPath, useLocation } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { IconLens, IconSidebar } from '@/components/icons'
import { ScrollArea } from '@/components/ScrollArea'
import { BranchSelect } from '@/layout/BranchSelect'
import { NAV_FOOTER, NAV_GROUPS, type NavItem, navVisible } from '@/layout/nav'

/** Essential shop/cashier routes shown in POS Touch Mode with short tablet-friendly labels. */
const POS_ROUTES: readonly { to: string; short: string }[] = [
  { to: '/pos', short: 'Kassa' },
  { to: '/exams', short: "Ko'rik" },
  { to: '/customers', short: 'Mijoz' },
  { to: '/doctors', short: 'Shifokor' },
  { to: '/workshop', short: 'Ustaxona' },
  { to: '/stock', short: 'Qoldiq' },
  { to: '/catalog', short: 'Tovar' },
]

function isActivePath(pathname: string, to: string): boolean {
  return Boolean(matchPath({ path: to, end: false }, pathname))
}

/**
 * Wide icon-above-label touch rail for tablets, 13" laptops, and monoblock POS terminals.
 * Permissions are derived directly from NAV_GROUPS / NAV_FOOTER (single source of truth).
 */
export function PosRail({
  onExit,
  onNavigate,
}: {
  onExit: () => void
  onNavigate: () => void
}) {
  const me = useMe().data
  const { pathname } = useLocation()
  const nav = useRef<HTMLElement>(null)
  // on a screen too short even for the smallest tiles the rail scrolls: the open page must still be in sight,
  // also when the rail gets shorter after the first paint (the observer fires once on start as well)
  useEffect(() => {
    const el = nav.current
    if (!el) return
    const ro = new ResizeObserver(() => el.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [pathname])

  const allItems = new Map<string, NavItem>(
    NAV_GROUPS.flatMap((g) => g.items).map((n) => [n.to, n]),
  )
  const items = POS_ROUTES.flatMap((cfg) => {
    const item = allItems.get(cfg.to)
    if (!item || !navVisible(me, item)) return []
    return [{ item, short: cfg.short }]
  })

  const pinItem = NAV_FOOTER.find((n) => n.to === '/pin' && navVisible(me, n))

  return (
    <div className="flex h-full w-full flex-col items-center bg-surface/95 backdrop-blur-xl">
      {/* Brand mark: gives its room to the menu on a very short screen (768px at 150% scaling) */}
      <div className="flex h-12 w-full shrink-0 items-center justify-center border-b border-line-soft [@media(max-height:34rem)]:hidden">
        <span className="flex size-9 items-center justify-center rounded-md bg-coat text-on-coat shadow-card">
          <IconLens size={20} />
        </span>
      </div>

      {/* Compact branch selector */}
      <div className="w-full shrink-0 border-b border-line-soft px-2 py-2">
        <BranchSelect compact />
      </div>

      {/* Large touch tiles. They share the height there is (64px down to 48px): a monoblock at 125% scaling is
          only ~614px high, and at a fixed 64px the last one was hidden behind a scroll nobody noticed. */}
      <ScrollArea className="min-h-0 w-full flex-1 overflow-y-auto" viewportClassName="px-2 py-2.5 [@media(max-height:44rem)]:py-1.5">
        <nav ref={nav} aria-label="POS menyu" className="flex h-full flex-col gap-1.5 [@media(max-height:44rem)]:gap-1">
          {items.map(({ item, short }) => {
            const active = isActivePath(pathname, item.to)
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                title={item.label}
                aria-current={active ? 'page' : undefined}
                className={`group flex max-h-16 min-h-12 w-full flex-1 touch-manipulation flex-col items-center justify-center gap-1 rounded-md px-1 py-1 text-center transition-[transform,background-color,color,box-shadow] select-none active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat ${
                  active
                    ? 'bg-coat text-on-coat shadow-card'
                    : 'text-muted hover:bg-coat-soft hover:text-coat-strong'
                }`}
              >
                <Icon size={24} className={active ? 'text-on-coat' : 'text-current'} />
                <span className="max-w-full truncate text-[11px] font-semibold leading-none tracking-tight">
                  {short}
                </span>
              </NavLink>
            )
          })}
        </nav>
      </ScrollArea>

      {/* Bottom terminal actions: employee PIN switch + exit back to full ERP */}
      <div className="flex w-full shrink-0 flex-col gap-1.5 border-t border-line-soft px-2 py-2.5 [@media(max-height:44rem)]:gap-1 [@media(max-height:44rem)]:py-1.5">
        {pinItem && (
          <NavLink
            to={pinItem.to}
            onClick={onNavigate}
            title={pinItem.label}
            className={({ isActive }) =>
              `flex min-h-14 w-full [@media(max-height:44rem)]:min-h-12 touch-manipulation flex-col items-center justify-center gap-1 rounded-md px-1 py-1.5 text-center transition-[transform,background-color,color] select-none active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat ${
                isActive
                  ? 'bg-coat-soft text-coat-strong'
                  : 'text-muted hover:bg-line-soft hover:text-ink'
              }`
            }
          >
            <pinItem.icon size={21} />
            <span className="text-[11px] font-semibold leading-none">PIN</span>
          </NavLink>
        )}
        <button
          type="button"
          onClick={onExit}
          title="To'liq ERP rejimiga qaytish"
          className="flex min-h-14 w-full [@media(max-height:44rem)]:min-h-12 touch-manipulation flex-col items-center justify-center gap-1 rounded-md border border-line bg-paper px-1 py-1.5 text-ink transition-[transform,background-color,border-color,color] select-none hover:border-coat hover:bg-coat-soft hover:text-coat-strong active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat"
        >
          <IconSidebar size={21} />
          <span className="text-[11px] font-semibold leading-none">ERP</span>
        </button>
      </div>
    </div>
  )
}
