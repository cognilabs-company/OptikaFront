import { lazy } from 'react'

export const PurchaseLayout = lazy(() => import('./PurchaseLayout').then((m) => ({ default: m.PurchaseLayout })))
export const OrdersPage = lazy(() => import('./OrdersPage').then((m) => ({ default: m.OrdersPage })))
export const SuppliersPage = lazy(() => import('./SuppliersPage').then((m) => ({ default: m.SuppliersPage })))
export const CustomsPage = lazy(() => import('./CustomsPage').then((m) => ({ default: m.CustomsPage })))
export const PurchaseOrderPage = lazy(() => import('./PurchaseOrderPage').then((m) => ({ default: m.PurchaseOrderPage })))
