import { Navigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { SectionLayout } from '@/features/accounting/common'
import { hasAnyPerm } from '@/lib/permissions'

import { COMMISSION_TABS as TABS, READ } from './tabs'


export function CommissionLayout() {
  return <SectionLayout title="Komissiya va KPI" label="Komissiya bo'limlari" tabs={TABS} />
}

/** /commission opens the rules; a user with only KPI access (a seller) goes straight to their KPI. */
export function CommissionIndex({ children }: { children: React.ReactNode }) {
  const me = useMe().data
  if (!hasAnyPerm(me, READ)) return <Navigate to="/commission/kpi" replace />
  return children
}
