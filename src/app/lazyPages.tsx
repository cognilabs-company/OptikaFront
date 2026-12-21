/** Feature screens load on first visit (smaller first download); the layouts show a spinner meanwhile. */
import { lazy } from 'react'

export const ExamsPage = lazy(() => import('@/features/exams/ExamsPage').then((m) => ({ default: m.ExamsPage })))
export const ExamPage = lazy(() => import('@/features/exams/ExamPage').then((m) => ({ default: m.ExamPage })))
export const PosPage = lazy(() => import('@/features/pos/PosPage').then((m) => ({ default: m.PosPage })))
export const CustomerDisplayPage = lazy(() =>
  import('@/features/pos/CustomerDisplayPage').then((m) => ({ default: m.CustomerDisplayPage })),
)
export const AbcReport = lazy(() => import('@/features/reports/AbcReport').then((m) => ({ default: m.AbcReport })))
export const DeadStockReport = lazy(() => import('@/features/reports/DeadStockReport').then((m) => ({ default: m.DeadStockReport })))
export const ReportsLayout = lazy(() => import('@/features/reports/ReportsLayout').then((m) => ({ default: m.ReportsLayout })))
export const SalesReport = lazy(() => import('@/features/reports/SalesReport').then((m) => ({ default: m.SalesReport })))
export const ValuationReport = lazy(() => import('@/features/reports/ValuationReport').then((m) => ({ default: m.ValuationReport })))
export const AdjustPage = lazy(() => import('@/features/stock/AdjustPage').then((m) => ({ default: m.AdjustPage })))
export const CountDetailPage = lazy(() => import('@/features/stock/CountDetailPage').then((m) => ({ default: m.CountDetailPage })))
export const CountsPage = lazy(() => import('@/features/stock/CountsPage').then((m) => ({ default: m.CountsPage })))
export const MovesPage = lazy(() => import('@/features/stock/MovesPage').then((m) => ({ default: m.MovesPage })))
export const StockIndex = lazy(() => import('@/features/stock/StockIndex').then((m) => ({ default: m.StockIndex })))
export const StockLayout = lazy(() => import('@/features/stock/StockLayout').then((m) => ({ default: m.StockLayout })))
export const TransferDetailPage = lazy(() => import('@/features/stock/TransferDetailPage').then((m) => ({ default: m.TransferDetailPage })))
export const TransfersPage = lazy(() => import('@/features/stock/TransfersPage').then((m) => ({ default: m.TransfersPage })))
