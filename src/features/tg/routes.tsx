import { Suspense } from 'react'
import { Navigate, type RouteObject } from 'react-router-dom'

import { FullPageSpinner } from '@/components/ui'

import {
  TgApp,
  TgBalancePage,
  TgHeld,
  TgHomePage,
  TgJobPage,
  TgPay,
  TgPayOrder,
  TgPos,
  TgSale,
  TgSales,
  TgScan,
  TgShift,
} from './lazy'
import { TgLoadError } from './TgLoadError'

/** The staff Telegram Mini App: outside the ERP layout and its login. */
export const tgRoutes: RouteObject = {
  path: '/tg-staff',
  errorElement: <TgLoadError />,
  element: (
    <Suspense fallback={<FullPageSpinner />}>
      <TgApp />
    </Suspense>
  ),
  children: [
    { index: true, element: <TgHomePage /> },
    { path: 'jobs/:id', element: <TgJobPage /> },
    { path: 'balance', element: <TgBalancePage /> },
    {
      path: 'pos',
      element: <TgPos />,
      children: [
        { index: true, element: <TgSale /> },
        { path: 'scan', element: <TgScan /> },
        { path: 'pay', element: <TgPay /> },
        { path: 'pay/:id', element: <TgPayOrder /> },
        { path: 'held', element: <TgHeld /> },
        { path: 'sales', element: <TgSales /> },
        { path: 'shift', element: <TgShift /> },
      ],
    },
    { path: '*', element: <Navigate to="/tg-staff" replace /> },
  ],
}
