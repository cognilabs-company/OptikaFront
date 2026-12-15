import type { SectionTab } from '@/features/accounting/common'

/** The section's pages: the in-page tabs and the sidebar both read this list (they always match). */
export const READ = ['commission.read']
export const COMMISSION_TABS: SectionTab[] = [
  { to: '/commission', end: true, label: 'Qoidalar', perms: READ },
  { to: '/commission/runs', label: 'Hisoblash', perms: READ },
  { to: '/commission/accruals', label: 'Hisoblanganlar', perms: READ },
  { to: '/commission/balances', label: 'Qoldiqlar', perms: READ },
  { to: '/commission/payouts', label: "To'lovlar", perms: READ },
  { to: '/commission/history', label: 'Tarix', perms: READ },
  { to: '/commission/kpi', label: 'KPI', perms: ['kpi.read_all', 'kpi.read_own'] },
]
