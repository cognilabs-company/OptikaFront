import type { ComponentType } from 'react'

import type { Me } from '@/api/types'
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
  IconReceipt,
  IconRegister,
  IconSettings,
  IconTag,
  IconUser,
  IconUsers,
  IconUserSwitch,
  IconWrench,
} from '@/components/icons'
import { ACCOUNTING_TABS } from '@/features/accounting/tabs'
import { CATALOG_TABS } from '@/features/catalog/tabs'
import { COMMISSION_TABS } from '@/features/commission/tabs'
import { CRM_TABS } from '@/features/crm/tabs'
import { CUSTOMERS_TABS } from '@/features/customers/tabs'
import { PURCHASE_TABS } from '@/features/purchase/tabs'
import { REPORT_TABS } from '@/features/reports/tabs'
import { SALES_PERMS, SALES_TABS } from '@/features/sales/tabs'
import { SETTINGS_TABS } from '@/features/settings/tabs'
import { STOCK_PERMS, STOCK_TABS } from '@/features/stock/tabs'
import { TREASURY_TABS } from '@/features/treasury/tabs'
import { canReadKpi, hasAnyPerm, hasPerm } from '@/lib/permissions'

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

/** Who may open Sozlamalar: any one of the admin permissions its tabs need. */
export const SETTINGS_PERMS = [
  'org.settings.manage',
  'org.user.manage',
  'org.branch.manage',
  'org.employee.manage',
  'pos.config.manage',
  'audit.read',
] as const

const EXAM_PAGES: readonly NavChild[] = [
  { to: '/exams', end: true, label: "Ko'riklar ro'yxati", perms: ['exam.read'] },
  { to: '/exams/new', end: true, label: "Yangi ko'rik", perms: ['exam.manage'] },
]

const PURCHASE_PAGES: readonly NavChild[] = [
  ...PURCHASE_TABS,
  { to: '/purchase/new', end: true, label: 'Yangi xarid buyurtmasi', perms: ['purchase.manage'] },
]

const CATALOG_PAGES: readonly NavChild[] = [
  ...CATALOG_TABS,
  { to: '/catalog/products/new', end: true, label: 'Yangi mahsulot', perms: ['catalog.manage'] },
]

const SALES_NAV_CHILDREN = SALES_TABS.filter((t) => t.to !== '/workshop' && t.to !== '/customers')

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
      { to: '/sales', label: 'Savdo nuqtasi', perms: SALES_PERMS, icon: IconReceipt, children: SALES_NAV_CHILDREN },
      { to: '/exams', label: "Ko'riklar", perms: ['exam.read'], icon: IconEye, children: EXAM_PAGES },
      { to: '/customers', label: 'Mijozlar', perms: ['customer.read'], icon: IconUsers, children: CUSTOMERS_TABS },
      {
        to: '/doctors',
        label: 'Shifokorlar',
        perms: ['customer.read', 'exam.read'],
        visible: (me) => !hasPerm(me, 'customer.read'),
        icon: IconUser,
      },
      { to: '/workshop', label: 'Ustaxona', perms: ['workshop.read'], icon: IconWrench },
      { to: '/crm', label: 'Call-center', perms: ['crm.reminder.read'], icon: IconPhone, children: CRM_TABS },
    ],
  },
  {
    title: 'Ombor',
    items: [
      { to: '/stock', label: 'Ombor', perms: STOCK_PERMS, icon: IconBox, children: STOCK_TABS },
      { to: '/catalog', label: 'Katalog', perms: ['catalog.read'], icon: IconTag, children: CATALOG_PAGES },
      { to: '/purchase', label: 'Xarid', perms: ['purchase.read'], icon: IconCart, children: PURCHASE_PAGES },
    ],
  },
  {
    title: 'Moliya',
    items: [
      {
        to: '/treasury',
        label: "G'aznachilik",
        perms: ['treasury.read', 'treasury.cashier'],
        icon: IconBank,
        children: TREASURY_TABS,
      },
      { to: '/accounting', label: 'Buxgalteriya', perms: ['accounting.read'], icon: IconBook, children: ACCOUNTING_TABS },
      {
        to: '/commission',
        label: 'Komissiya va KPI',
        perms: ['commission.read', 'kpi.read_all', 'kpi.read_own'],
        visible: (me) => hasPerm(me, 'commission.read') || canReadKpi(me),
        icon: IconPercent,
        children: COMMISSION_TABS,
      },
      { to: '/reports', label: 'Hisobotlar', perms: ['report.read'], icon: IconChart, children: REPORT_TABS },
    ],
  },
]

/** Pinned to the bottom of the menu. */
export const NAV_FOOTER: readonly NavItem[] = [
  { to: '/settings', label: 'Sozlamalar', perms: SETTINGS_PERMS, icon: IconSettings, children: SETTINGS_TABS },
  // every role can switch the employee at this terminal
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
