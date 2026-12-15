import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import { CommissionIndex } from './CommissionLayout'
import { AccrualsPage, BalancesPage, CommissionLayout, HistoryPage, KpiPage, PayoutsPage, RulesPage, RunsPage } from './lazy'

const READ = ['commission.read']

export const commissionRoutes: RouteObject[] = [
  {
    path: 'commission',
    element: guard(['commission.read', 'kpi.read_all', 'kpi.read_own'], <CommissionLayout />),
    children: [
      { index: true, element: <CommissionIndex><RulesPage /></CommissionIndex> },
      { path: 'runs', element: guard(READ, <RunsPage />) },
      { path: 'accruals', element: guard(READ, <AccrualsPage />) },
      { path: 'balances', element: guard(READ, <BalancesPage />) },
      { path: 'payouts', element: guard(READ, <PayoutsPage />) },
      { path: 'history', element: guard(READ, <HistoryPage />) },
      { path: 'kpi', element: guard(['kpi.read_all', 'kpi.read_own'], <KpiPage />) },
    ],
  },
]
