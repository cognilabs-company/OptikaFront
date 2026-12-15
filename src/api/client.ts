import axios from 'axios'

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
})
