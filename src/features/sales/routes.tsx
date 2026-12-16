import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import { OrdersPage, OverviewPage, PaymentsPage, SalesLayout, ShiftsPage } from './lazy'
import { SALES_PERMS } from './tabs'

export const salesRoutes: RouteObject[] = [
  {
    path: 'sales',
    element: guard(SALES_PERMS, <SalesLayout />),
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'orders', element: <OrdersPage /> },
      { path: 'sessions', element: <ShiftsPage /> },
      { path: 'payments', element: <PaymentsPage /> },
    ],
  },
]
