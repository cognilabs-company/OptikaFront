import { lazy } from 'react'

const page = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })))

export const SalesLayout = page(() => import('./SalesLayout'), 'SalesLayout')
export const OverviewPage = page(() => import('./OverviewPage'), 'OverviewPage')
export const OrdersPage = page(() => import('./OrdersPage'), 'OrdersPage')
export const ShiftsPage = page(() => import('./ShiftsPage'), 'ShiftsPage')
export const PaymentsPage = page(() => import('./PaymentsPage'), 'PaymentsPage')
