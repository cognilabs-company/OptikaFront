import { STOCK_PERMS } from '@/features/stock/tabs'

export interface NavItem {
  to: string
  label: string
  perms: readonly string[] // any one of them (like backend `require`)
}

export const NAV: readonly NavItem[] = [
  { to: '/', label: 'Bosh sahifa', perms: [] },
  { to: '/pos', label: 'Kassa', perms: ['pos.sell'] },
  { to: '/exams', label: "Ko'riklar", perms: ['exam.read'] },
  { to: '/stock', label: 'Ombor', perms: STOCK_PERMS },
  { to: '/reports', label: 'Hisobotlar', perms: ['report.read'] },
  { to: '/pin', label: 'Xodim (PIN)', perms: ['org.branch.read'] }, // every role: switch back from any employee
]
