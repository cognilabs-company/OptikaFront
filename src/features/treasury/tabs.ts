import type { SectionTab } from '@/features/accounting/common'

/** The section's pages: the in-page tabs and the sidebar both read this list (they always match). */
const READ = ['treasury.read', 'treasury.cashier']
export const TREASURY_TABS: SectionTab[] = [
  { to: '/treasury', end: true, label: 'Hisoblar', perms: READ },
  { to: '/treasury/statement', label: 'Kassa kitobi', perms: ['treasury.read'] },
  { to: '/treasury/transactions', label: 'Daromad / xarajat', perms: READ },
  { to: '/treasury/transfers', label: "O'tkazmalar", perms: ['treasury.read'] },
  { to: '/treasury/categories', label: 'Toifalar', perms: ['treasury.manage'] },
  { to: '/treasury/reports', label: 'Hisobotlar', navLabel: 'Pul hisobotlari', perms: ['treasury.read'] },
]
