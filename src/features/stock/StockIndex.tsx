import { Navigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { hasAnyPerm, hasPerm } from '@/lib/permissions'

import { QuantsPage } from './QuantsPage'
import { STOCK_TABS } from './tabs'

/** Stock list for those who may read it; otherwise the first tab the user may open (e.g. counting only). */
export function StockIndex() {
  const me = useMe().data
  if (hasPerm(me, 'stock.read')) return <QuantsPage />
  const first = STOCK_TABS.find((t) => hasAnyPerm(me, t.perms))
  return first ? <Navigate to={first.to} replace /> : null
}
