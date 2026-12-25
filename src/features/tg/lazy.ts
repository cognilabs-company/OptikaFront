import { lazy } from 'react'

import { loadTelegram } from './telegram'

// Telegram's script first: it reads the sign-in data from the address before any screen asks for it
export const TgApp = lazy(async () => {
  const [m] = await Promise.all([import('./TgApp'), loadTelegram()])
  return { default: m.TgApp }
})
export const TgHomePage = lazy(() => import('./TgHomePage').then((m) => ({ default: m.TgHomePage })))
// the till on the phone: its own chunk, a master never downloads it
const pos = () => import('./pos')
export const TgPos = lazy(() => pos().then((m) => ({ default: m.TgPos })))
export const TgSale = lazy(() => pos().then((m) => ({ default: m.TgSale })))
export const TgScan = lazy(() => pos().then((m) => ({ default: m.TgScan })))
export const TgPay = lazy(() => pos().then((m) => ({ default: m.TgPay })))
export const TgPayOrder = lazy(() => pos().then((m) => ({ default: m.TgPayOrder })))
export const TgHeld = lazy(() => pos().then((m) => ({ default: m.TgHeld })))
export const TgSales = lazy(() => pos().then((m) => ({ default: m.TgSales })))
export const TgShift = lazy(() => pos().then((m) => ({ default: m.TgShift })))
export const TgJobPage = lazy(() => import('./TgJobPage').then((m) => ({ default: m.TgJobPage })))
export const TgBalancePage = lazy(() => import('./TgBalancePage').then((m) => ({ default: m.TgBalancePage })))
