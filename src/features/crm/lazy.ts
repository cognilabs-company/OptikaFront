import { lazy } from 'react'

export const CrmLayout = lazy(() => import('./CrmLayout').then((m) => ({ default: m.CrmLayout })))
export const LensesPage = lazy(() => import('./LensesPage').then((m) => ({ default: m.LensesPage })))
export const NotificationsPage = lazy(() => import('./NotificationsPage').then((m) => ({ default: m.NotificationsPage })))
export const FaqPage = lazy(() => import('./FaqPage').then((m) => ({ default: m.FaqPage })))
