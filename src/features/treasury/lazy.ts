import { lazy } from 'react'

const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })))

export const TreasuryLayout = page(() => import('./TreasuryLayout'), 'TreasuryLayout')
export const AccountsPage = page(() => import('./AccountsPage'), 'AccountsPage')
export const StatementPage = page(() => import('./StatementPage'), 'StatementPage')
export const TransactionsPage = page(() => import('./TransactionsPage'), 'TransactionsPage')
export const TransfersPage = page(() => import('./TransfersPage'), 'TransfersPage')
export const CategoriesPage = page(() => import('./CategoriesPage'), 'CategoriesPage')
export const ReportsPage = page(() => import('./ReportsPage'), 'ReportsPage')
