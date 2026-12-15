import { Navigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { SectionLayout, type SectionTab } from '@/features/accounting/common'
import { hasAnyPerm } from '@/lib/permissions'

const READ = ['commission.read']
const TABS: SectionTab[] = [
  { to: '/commission', end: true, label: 'Qoidalar', perms: READ },
  { to: '/commission/runs', label: 'Hisoblash', perms: READ },
  { to: '/commission/accruals', label: 'Hisoblanganlar', perms: READ },
  { to: '/commission/balances', label: 'Qoldiqlar', perms: READ },
  { to: '/commission/payouts', label: "To'lovlar", perms: READ },
  { to: '/commission/history', label: 'Tarix', perms: READ },
  { to: '/commission/kpi', label: 'KPI', perms: ['kpi.read_all', 'kpi.read_own'] },
]

export function CommissionLayout() {
  return <SectionLayout title="Komissiya va KPI" label="Komissiya bo'limlari" tabs={TABS} />
}

/** /commission opens the rules; a user with only KPI access (a seller) goes straight to their KPI. */
export function CommissionIndex({ children }: { children: React.ReactNode }) {
  const me = useMe().data
  if (!hasAnyPerm(me, READ)) return <Navigate to="/commission/kpi" replace />
  return children
}
