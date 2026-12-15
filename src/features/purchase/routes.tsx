import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import { CustomsPage, OrdersPage, PurchaseLayout, PurchaseOrderPage, SuppliersPage } from './lazy'


const READ = ['purchase.read']

export const purchaseRoutes: RouteObject[] = [
  {
    path: 'purchase',
    element: guard(READ, <PurchaseLayout />),
    children: [
      { index: true, element: <OrdersPage /> },
      { path: 'suppliers', element: <SuppliersPage /> },
      { path: 'customs', element: <CustomsPage /> },
    ],
  },
  { path: 'purchase/new', element: guard(['purchase.manage'], <PurchaseOrderPage />) },
  { path: 'purchase/:id', element: guard(READ, <PurchaseOrderPage />) },
]
