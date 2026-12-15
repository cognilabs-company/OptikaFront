import { lazy } from 'react'

const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })))

export const CommissionLayout = page(() => import('./CommissionLayout'), 'CommissionLayout')
export const RulesPage = page(() => import('./RulesPage'), 'RulesPage')
export const RunsPage = page(() => import('./RunsPage'), 'RunsPage')
export const AccrualsPage = page(() => import('./AccrualsPage'), 'AccrualsPage')
export const BalancesPage = page(() => import('./BalancesPage'), 'BalancesPage')
export const PayoutsPage = page(() => import('./PayoutsPage'), 'PayoutsPage')
export const HistoryPage = page(() => import('./HistoryPage'), 'HistoryPage')
export const KpiPage = page(() => import('./KpiPage'), 'KpiPage')
