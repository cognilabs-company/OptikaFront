import type { ComponentType } from 'react'

import { IconBox, IconChart, IconEye, IconHome, IconRegister, IconUserSwitch } from '@/components/icons'
import { STOCK_PERMS } from '@/features/stock/tabs'

export interface NavItem {
  to: string
  label: string
  perms: readonly string[] // any one of them (like backend `require`)
  icon: ComponentType<{ size?: number; className?: string }>
}

export interface NavGroup {
  title: string | null // null: no heading (the home link on top)
  items: readonly NavItem[]
}

/** Menu groups: a section heading only appears when the user sees at least one item in it. */
export const NAV_GROUPS: readonly NavGroup[] = [
  { title: null, items: [{ to: '/', label: 'Bosh sahifa', perms: [], icon: IconHome }] },
  {
    title: 'Savdo',
    items: [
      { to: '/pos', label: 'Kassa', perms: ['pos.sell'], icon: IconRegister },
      { to: '/exams', label: "Ko'riklar", perms: ['exam.read'], icon: IconEye },
    ],
  },
  {
    title: 'Boshqaruv',
    items: [
      { to: '/stock', label: 'Ombor', perms: STOCK_PERMS, icon: IconBox },
      { to: '/reports', label: 'Hisobotlar', perms: ['report.read'], icon: IconChart },
    ],
  },
]

/** Pinned to the bottom of the menu: every role can switch the employee at this terminal. */
export const NAV_FOOTER: NavItem = { to: '/pin', label: 'Xodim (PIN)', perms: ['org.branch.read'], icon: IconUserSwitch }

/** Flat list (home page shortcuts). */
export const NAV: readonly NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), NAV_FOOTER]
