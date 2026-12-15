import type { ComponentType } from 'react'

import {
  IconBank,
  IconBook,
  IconBox,
  IconCart,
  IconChart,
  IconEye,
  IconHome,
  IconPercent,
  IconPhone,
  IconRegister,
  IconSettings,
  IconTag,
  IconUsers,
  IconUserSwitch,
  IconWrench,
} from '@/components/icons'
import type { Me } from '@/api/types'
import { STOCK_PERMS } from '@/features/stock/tabs'
import { canReadKpi, hasAnyPerm, hasPerm } from '@/lib/permissions'

export interface NavItem {
  to: string
  label: string
  perms: readonly string[] // any one of them (like backend `require`)
  icon: ComponentType<{ size?: number; className?: string }>
  /** extra condition on top of perms (e.g. KPI-only users need an employee card) */
  visible?: (me: Me | null | undefined) => boolean
}

export interface NavGroup {
  title: string | null // null: no heading (the home link on top)
  items: readonly NavItem[]
}

/** Who may open Sozlamalar: any one of the admin permissions its tabs need. */
export const SETTINGS_PERMS = [
  'org.settings.manage',
  'org.user.manage',
  'org.branch.manage',
  'org.employee.manage',
  'pos.config.manage',
  'audit.read',
] as const

/**
 * Menu groups (compact: a heading appears only when the user sees at least one item in it).
 * Permissions mirror the backend `require` of each section's main list endpoint.
 */
export const NAV_GROUPS: readonly NavGroup[] = [
  { title: null, items: [{ to: '/', label: 'Bosh sahifa', perms: [], icon: IconHome }] },
  {
    title: 'Savdo',
    items: [
      { to: '/pos', label: 'Kassa', perms: ['pos.sell'], icon: IconRegister },
      { to: '/exams', label: "Ko'riklar", perms: ['exam.read'], icon: IconEye },
      { to: '/customers', label: 'Mijozlar', perms: ['customer.read'], icon: IconUsers },
      { to: '/workshop', label: 'Ustaxona', perms: ['workshop.read'], icon: IconWrench },
      { to: '/crm', label: 'Call-center', perms: ['crm.reminder.read'], icon: IconPhone },
    ],
  },
  {
    title: 'Ombor',
    items: [
      { to: '/stock', label: 'Ombor', perms: STOCK_PERMS, icon: IconBox },
      { to: '/catalog', label: 'Katalog', perms: ['catalog.read'], icon: IconTag },
      { to: '/purchase', label: 'Xarid', perms: ['purchase.read'], icon: IconCart },
    ],
  },
  {
    title: 'Moliya',
    items: [
      { to: '/treasury', label: "G'aznachilik", perms: ['treasury.read', 'treasury.cashier'], icon: IconBank },
      { to: '/accounting', label: 'Buxgalteriya', perms: ['accounting.read'], icon: IconBook },
      {
        to: '/commission',
        label: 'Komissiya va KPI',
        perms: ['commission.read', 'kpi.read_all', 'kpi.read_own'],
        visible: (me) => hasPerm(me, 'commission.read') || canReadKpi(me),
        icon: IconPercent,
      },
      { to: '/reports', label: 'Hisobotlar', perms: ['report.read'], icon: IconChart },
    ],
  },
]

/** Pinned to the bottom of the menu. */
export const NAV_FOOTER: readonly NavItem[] = [
  { to: '/settings', label: 'Sozlamalar', perms: SETTINGS_PERMS, icon: IconSettings },
  // every role can switch the employee at this terminal
  { to: '/pin', label: 'Xodim (PIN)', perms: ['org.branch.read'], icon: IconUserSwitch },
]

/** Flat list (home page shortcuts). */
export const NAV: readonly NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), ...NAV_FOOTER]

/** The menu items this user sees (permissions + the item's extra condition). */
export function navVisible(me: Me | null | undefined, n: NavItem): boolean {
  return hasAnyPerm(me, n.perms) && (n.visible?.(me) ?? true)
}
