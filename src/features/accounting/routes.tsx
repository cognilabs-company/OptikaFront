import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import {
  AccountingLayout,
  ChartPage,
  EntriesPage,
  InterBranchPage,
  ManualEntryPage,
  PartnerBalancesPage,
  ProfitLossPage,
  RatesPage,
  StatementPage,
  TrialBalancePage,
} from './lazy'

export const accountingRoutes: RouteObject[] = [
  {
    path: 'accounting',
    element: guard(['accounting.read'], <AccountingLayout />),
    children: [
      { index: true, element: <ChartPage /> },
      { path: 'entries', element: <EntriesPage /> },
      { path: 'manual', element: guard(['accounting.manage'], <ManualEntryPage />) },
      { path: 'trial-balance', element: <TrialBalancePage /> },
      { path: 'partners', element: <PartnerBalancesPage /> },
      { path: 'statement', element: <StatementPage /> },
      { path: 'profit-loss', element: <ProfitLossPage /> },
      { path: 'rates', element: <RatesPage /> },
      { path: 'interbranch', element: guard(['accounting.read', 'treasury.read'], <InterBranchPage />) },
    ],
  },
]
