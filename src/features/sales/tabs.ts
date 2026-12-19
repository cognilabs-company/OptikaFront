import type { SectionTab } from '@/features/accounting/common'

/** Savdo nuqtasi (like Odoo's Point of Sale back office): the in-page tabs and the sidebar read this list. */
export const SALES_PERMS = ['pos.sell'] as const
export const SALES_TABS: SectionTab[] = [
  { to: '/sales', end: true, label: "Umumiy ko'rinish", perms: SALES_PERMS },
  { to: '/sales/orders', label: 'Buyurtmalar', perms: SALES_PERMS },
  { to: '/sales/sessions', label: 'Sessiyalar', perms: SALES_PERMS },
  { to: '/sales/payments', label: "To'lovlar", perms: SALES_PERMS },
  { to: '/workshop', label: 'Ustaxona', perms: ['workshop.read'] },
  { to: '/customers', label: 'Mijozlar', perms: ['customer.read'] },
]
