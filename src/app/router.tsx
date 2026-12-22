import type { ReactNode } from 'react'
import { createBrowserRouter } from 'react-router-dom'

import { LoginPage } from '@/features/auth/LoginPage'
import { PinPage } from '@/features/auth/PinPage'
import { RequireAuth, RequirePerm } from '@/features/auth/RequireAuth'
import { STOCK_PERMS } from '@/features/stock/tabs'
import { customersRoutes } from '@/features/customers/routes'
import { workshopRoutes } from '@/features/workshop/routes'
import { crmRoutes } from '@/features/crm/routes'
import { catalogRoutes } from '@/features/catalog/routes'
import { purchaseRoutes } from '@/features/purchase/routes'
import { accountingRoutes } from '@/features/accounting/routes'
import { treasuryRoutes } from '@/features/treasury/routes'
import { commissionRoutes } from '@/features/commission/routes'
import { settingsRoutes } from '@/features/settings/routes'
import { salesRoutes } from '@/features/sales/routes'
import { tgRoutes } from '@/features/tg/routes'
import { AppLayout } from '@/layout/AppLayout'
import { HomePage } from '@/pages/HomePage'
import { NotFound } from '@/pages/NotFound'
import { RouteError } from '@/pages/RouteError'

import {
  AbcReport,
  AdjustPage,
  CountDetailPage,
  CountsPage,
  DeadStockReport,
  ExamPage,
  ExamsPage,
  MovesPage,
  CustomerDisplayPage,
  PosPage,
  ReportsLayout,
  SalesReport,
  StockIndex,
  StockLayout,
  TransferDetailPage,
  TransfersPage,
  ValuationReport,
} from './lazyPages'


const guard = (perms: readonly string[], page: ReactNode) => <RequirePerm perms={perms}>{page}</RequirePerm>

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  {
    path: '/pos/display',
    errorElement: <RouteError />,
    element: <CustomerDisplayPage />,
  },
  tgRoutes,
  {
    path: '/',
    errorElement: <RouteError />,
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomePage /> },
      {
        path: 'pin',
        element: (
          <RequirePerm perms={['org.branch.read']}>
            <PinPage />
          </RequirePerm>
        ),
      },
      {
        path: 'pos',
        element: (
          <RequirePerm perms={['pos.sell']}>
            <PosPage />
          </RequirePerm>
        ),
      },
      { path: 'exams', element: guard(['exam.read'], <ExamsPage />) },
      { path: 'exams/new', element: guard(['exam.manage'], <ExamPage />) },
      { path: 'exams/:id', element: guard(['exam.read'], <ExamPage />) },
      {
        path: 'stock',
        element: (
          <RequirePerm perms={STOCK_PERMS}>
            <StockLayout />
          </RequirePerm>
        ),
        children: [
          { index: true, element: <StockIndex /> },
          { path: 'moves', element: guard(['stock.read'], <MovesPage />) },
          { path: 'adjust', element: guard(['stock.adjust'], <AdjustPage />) },
          { path: 'counts', element: guard(['stock.count'], <CountsPage />) },
          { path: 'counts/:id', element: guard(['stock.count'], <CountDetailPage />) },
          { path: 'transfers', element: guard(['stock.read', 'transfer.manage', 'transfer.receive'], <TransfersPage />) },
          { path: 'transfers/:id', element: guard(['stock.read', 'transfer.manage', 'transfer.receive'], <TransferDetailPage />) },
        ],
      },
      {
        path: 'reports',
        element: (
          <RequirePerm perms={['report.read']}>
            <ReportsLayout />
          </RequirePerm>
        ),
        children: [
          { index: true, element: <SalesReport /> },
          { path: 'abc', element: <AbcReport /> },
          { path: 'dead-stock', element: <DeadStockReport /> },
          { path: 'valuation', element: guard(['cost.view'], <ValuationReport />) },
        ],
      },
      ...customersRoutes, ...workshopRoutes, ...crmRoutes, ...catalogRoutes, ...purchaseRoutes, ...accountingRoutes, ...treasuryRoutes, ...commissionRoutes, ...settingsRoutes, ...salesRoutes,
      { path: '*', element: <NotFound /> },
    ],
  },
])
