import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import { AccountsPage, CategoriesPage, ReportsPage, StatementPage, TransactionsPage, TransfersPage, TreasuryLayout } from './lazy'

const READ = ['treasury.read', 'treasury.cashier']

export const treasuryRoutes: RouteObject[] = [
  {
    path: 'treasury',
    element: guard(READ, <TreasuryLayout />),
    children: [
      { index: true, element: <AccountsPage /> },
      { path: 'statement', element: guard(['treasury.read'], <StatementPage />) },
      { path: 'transactions', element: <TransactionsPage /> },
      { path: 'transfers', element: guard(['treasury.read'], <TransfersPage />) },
      { path: 'categories', element: guard(['treasury.manage'], <CategoriesPage />) },
      { path: 'reports', element: guard(['treasury.read'], <ReportsPage />) },
    ],
  },
]
