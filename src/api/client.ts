import axios, { isAxiosError, isCancel } from 'axios'

import { markConnectionOffline, markConnectionOnline, probeConnection } from '@/lib/connection'

/**
 * Same-origin API (Vite proxies /api in dev, nginx in prod). The session JWT lives in an httpOnly cookie set by
 * the backend: page scripts never see it. "X-Requested-With" marks the web app: the backend then keeps the token
 * out of the response body, and requires this header for cookie-authenticated writes (CSRF guard).
 */
export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  timeout: 30_000,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
  paramsSerializer: { indexes: null }, // a list goes as branch_id=a&branch_id=b (FastAPI), not branch_id[]=a
})

api.interceptors.response.use(
  (response) => {
    markConnectionOnline()
    return response
  },
  (err: unknown) => {
    if (isCancel(err)) return Promise.reject(err)
    if (isAxiosError(err)) {
      if (err.code === 'ERR_CANCELED') return Promise.reject(err)
      if (!err.response) {
        if (err.code === 'ECONNABORTED') {
          // A single slow query timed out; verify real reachability instead of flashing offline blindly.
          void probeConnection()
        } else {
          const reason = typeof navigator !== 'undefined' && !navigator.onLine ? 'network' : 'server'
          markConnectionOffline(reason)
        }
      } else {
        const status = err.response.status
        const proxyError = Boolean(err.response.headers['x-vercel-error'])
        if (status === 502 || status === 504 || proxyError) {
          markConnectionOffline('server')
        } else {
          markConnectionOnline()
        }
      }
    }
    return Promise.reject(err instanceof Error ? err : new Error('Request failed'))
  },
)
