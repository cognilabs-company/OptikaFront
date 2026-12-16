import type { ComponentType, ReactNode } from 'react'
import { NavLink, type To } from 'react-router-dom'

import { useHiddenPage } from '@/lib/viewMode'

type IconC = ComponentType<{ size?: number; className?: string }>

const BAR = 'flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
const ITEM =
  '-mb-px flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors'
const ON = 'border-coat text-coat-strong'
const OFF = 'border-transparent text-muted hover:border-line hover:text-ink'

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
    <nav aria-label={label} className={BAR}>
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

export const TAB_BAR = BAR
