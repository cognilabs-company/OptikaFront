import { lazy } from 'react'

const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })))

export const AccountingLayout = page(() => import('./AccountingLayout'), 'AccountingLayout')
export const ChartPage = page(() => import('./ChartPage'), 'ChartPage')
export const EntriesPage = page(() => import('./EntriesPage'), 'EntriesPage')
export const ManualEntryPage = page(() => import('./ManualEntryPage'), 'ManualEntryPage')
export const TrialBalancePage = page(() => import('./TrialBalancePage'), 'TrialBalancePage')
export const PartnerBalancesPage = page(() => import('./PartnerBalancesPage'), 'PartnerBalancesPage')
export const StatementPage = page(() => import('./StatementPage'), 'StatementPage')
export const ProfitLossPage = page(() => import('./ProfitLossPage'), 'ProfitLossPage')
export const RatesPage = page(() => import('./RatesPage'), 'RatesPage')
export const InterBranchPage = page(() => import('./InterBranchPage'), 'InterBranchPage')
