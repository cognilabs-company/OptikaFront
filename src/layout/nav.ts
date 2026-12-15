import type { ComponentType } from 'react'

import type { Me } from '@/api/types'
import { IconBox, IconChart, IconEye, IconHome, IconRegister, IconUserSwitch } from '@/components/icons'
import { REPORT_TABS } from '@/features/reports/tabs'
import { STOCK_PERMS, STOCK_TABS } from '@/features/stock/tabs'
import { hasAnyPerm } from '@/lib/permissions'

/** A sub-page of a section: the same list drives the section's in-page tabs and the sidebar. */
export interface NavChild {
  to: string
  label: string
  /** shorter or unambiguous text for the sidebar (the tab keeps `label`) */
  navLabel?: string
  end?: boolean
  perms: readonly string[] // any one of them
  /** the backend's list permission when it differs from `perms` (any one; both must hold) */
  list?: readonly string[]
}

export interface NavItem {
  to: string
  label: string
  perms: readonly string[] // any one of them (like backend `require`)
  icon: ComponentType<{ size?: number; className?: string }>
  /** extra condition on top of perms (e.g. KPI-only users need an employee card) */
  visible?: (me: Me | null | undefined) => boolean
  children?: readonly NavChild[]
}

export interface NavGroup {
  title: string | null // null: no heading (the home link on top)
  items: readonly NavItem[]
}

const EXAM_PAGES: readonly NavChild[] = [
  { to: '/exams', end: true, label: "Ko'riklar ro'yxati", perms: ['exam.read'] },
  { to: '/exams/new', end: true, label: "Yangi ko'rik", perms: ['exam.manage'] },
]

/** Menu groups: a section heading only appears when the user sees at least one item in it. */
export const NAV_GROUPS: readonly NavGroup[] = [
  { title: null, items: [{ to: '/', label: 'Bosh sahifa', perms: [], icon: IconHome }] },
  {
    title: 'Savdo',
    items: [
      { to: '/pos', label: 'Kassa', perms: ['pos.sell'], icon: IconRegister },
      { to: '/exams', label: "Ko'riklar", perms: ['exam.read'], icon: IconEye, children: EXAM_PAGES },
    ],
  },
  {
    title: 'Boshqaruv',
    items: [
      { to: '/stock', label: 'Ombor', perms: STOCK_PERMS, icon: IconBox, children: STOCK_TABS },
      { to: '/reports', label: 'Hisobotlar', perms: ['report.read'], icon: IconChart, children: REPORT_TABS },
    ],
  },
]

/** Pinned to the bottom of the menu: every role can switch the employee at this terminal. */
export const NAV_FOOTER: readonly NavItem[] = [
  { to: '/pin', label: 'Xodim (PIN)', perms: ['org.branch.read'], icon: IconUserSwitch },
]

/** Flat list (home page shortcuts). */
export const NAV: readonly NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), ...NAV_FOOTER]

/** The menu items this user sees (permissions + the item's extra condition). */
export function navVisible(me: Me | null | undefined, n: NavItem): boolean {
  return hasAnyPerm(me, n.perms) && (n.visible?.(me) ?? true)
}

/** A sub-page the user may open (its permission, and the list permission when the backend asks another one). */
export function navChildVisible(me: Me | null | undefined, c: NavChild): boolean {
  return hasAnyPerm(me, c.perms) && (!c.list || hasAnyPerm(me, c.list))
}
