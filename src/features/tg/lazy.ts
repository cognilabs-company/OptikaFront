import { lazy } from 'react'

import { loadTelegram } from './telegram'

// Telegram's script first: it reads the sign-in data from the address before any screen asks for it
export const TgApp = lazy(async () => {
  const [m] = await Promise.all([import('./TgApp'), loadTelegram()])
  return { default: m.TgApp }
})
export const TgHomePage = lazy(() => import('./TgHomePage').then((m) => ({ default: m.TgHomePage })))
export const TgJobPage = lazy(() => import('./TgJobPage').then((m) => ({ default: m.TgJobPage })))
export const TgBalancePage = lazy(() => import('./TgBalancePage').then((m) => ({ default: m.TgBalancePage })))
