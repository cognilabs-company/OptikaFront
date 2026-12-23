import type { ComponentType, ReactNode } from 'react'
import { NavLink, type To } from 'react-router-dom'

import { useHiddenPage } from '@/lib/viewMode'

type IconC = ComponentType<{ size?: number; className?: string }>

/** The white card tabs sit in. Kassa puts its tool buttons in the same card, so it is separate from the strip. */
export const TAB_CARD = 'rounded-lg border border-line bg-surface p-1 shadow-card'
export const TAB_STRIP =
  'flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
/** A tablist on its own: as wide as its tabs, scrolls sideways on a phone. */
export const TAB_BAR = `${TAB_STRIP} ${TAB_CARD} w-fit max-w-full`
const ITEM =
  'inline-flex h-9 shrink-0 touch-manipulation items-center gap-1.5 rounded-md px-3 text-sm font-semibold whitespace-nowrap transition-[transform,background-color,color] select-none active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat disabled:opacity-50'
const ON = 'bg-coat text-on-coat shadow-card'
const OFF = 'text-muted hover:bg-line-soft hover:text-ink'

/** Section tabs that are routes (Ombor, Hisobotlar): one row, scrolls sideways on a phone instead of wrapping. */
export function LinkTabs({
  label,
  tabs,
}: {
  label: string
  tabs: readonly { to: To; label: string; end?: boolean; icon?: IconC }[]
}) {
  const hidden = useHiddenPage() // To'liq mode drops the pages the shop does not use
  return (
    <nav aria-label={label} className={TAB_BAR}>
      {tabs.filter((t) => typeof t.to !== 'string' || !hidden(t.to)).map((t) => (
        <NavLink
          key={typeof t.to === 'string' ? t.to : (t.to.pathname ?? t.label)}
          to={t.to}
          end={t.end}
          className={({ isActive }) => `${ITEM} ${isActive ? ON : OFF}`}
        >
          {t.icon && <t.icon size={16} />}
          {t.label}
        </NavLink>
      ))}
    </nav>
  )
}

/** Same look for in-page tabs (role=tab). The caller owns state and keyboard (←/→). */
export function TabButton({
  selected,
  children,
  icon: Icon,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; icon?: IconC; children: ReactNode }) {
  return (
    <button type="button" role="tab" aria-selected={selected} className={`${ITEM} ${selected ? ON : OFF}`} {...rest}>
      {Icon && <Icon size={16} />}
      {children}
    </button>
  )
}
