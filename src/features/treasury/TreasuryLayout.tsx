import { SectionLayout, type SectionTab } from '@/features/accounting/common'

const READ = ['treasury.read', 'treasury.cashier']
const TABS: SectionTab[] = [
  { to: '/treasury', end: true, label: 'Hisoblar', perms: READ },
  { to: '/treasury/statement', label: 'Kassa kitobi', perms: ['treasury.read'] },
  { to: '/treasury/transactions', label: 'Daromad / xarajat', perms: READ },
  { to: '/treasury/transfers', label: "O'tkazmalar", perms: ['treasury.read'] },
  { to: '/treasury/categories', label: 'Toifalar', perms: ['treasury.manage'] },
  { to: '/treasury/reports', label: 'Hisobotlar', perms: ['treasury.read'] },
]

export function TreasuryLayout() {
  return <SectionLayout title="G'aznachilik" label="G'aznachilik bo'limlari" tabs={TABS} />
}
