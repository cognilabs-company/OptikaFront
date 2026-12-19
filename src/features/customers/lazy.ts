import { lazy } from 'react'

export const CustomersLayout = lazy(() => import('./CustomersLayout').then((m) => ({ default: m.CustomersLayout })))
export const CustomersPage = lazy(() => import('./CustomersPage').then((m) => ({ default: m.CustomersPage })))
export const CustomerPage = lazy(() => import('./CustomerPage').then((m) => ({ default: m.CustomerPage })))
export const DoctorsPage = lazy(() => import('./DoctorsPage').then((m) => ({ default: m.DoctorsPage })))
export const DoctorPage = lazy(() => import('./DoctorPage').then((m) => ({ default: m.DoctorPage })))
