import { useSearchParams } from 'react-router-dom'

import { useBranches } from '@/api/branches'
import { formatMoney, formatQty } from '@/lib/format'
import { normalizeAmount } from '@/lib/money'
import { useSetParams } from '@/lib/urlParams'

/** Query string for an API print link: drops empty values. */
export function apiUrl(path: string, params: Record<string, string | number | string[] | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) for (const x of [v].flat()) if (x !== undefined && x !== '') q.append(k, String(x))
  return `/api/v1${path}?${q.toString()}`
}

/** Drops '' / undefined so the backend applies its defaults. */
export function clean<T extends Record<string, unknown>>(p: T): Record<string, unknown> {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v !== undefined && v !== null))
}

/** A money / decimal input is valid when it parses (spaces and comma allowed) and is > 0. */
export function positiveAmount(raw: string): boolean {
  const t = normalizeAmount(raw)
  return /^\d+(\.\d{1,4})?$/.test(t) && Number(t) > 0
}

/** A free-text filter kept in the URL (the caller validates it against its options when it matters). */
export function useUrlParam(name: string): [string, (v: string) => void] {
  const [params] = useSearchParams()
  const set = useSetParams()
  return [params.get(name) ?? '', (v: string) => set({ [name]: v })]
}

/** Branch id → name, from the user's own branch list. */
export function useBranchNames(): (id: string | null | undefined) => string {
  const branches = useBranches().data ?? []
  return (id) => (id ? (branches.find((b) => b.id === id)?.name ?? '—') : '—')
}

/** UZS goes through formatMoney ("1 250 000 so'm"); a foreign currency shows the number and its code. */
export function moneyIn(amount: string, currency: string | null | undefined): string {
  return !currency || currency === 'UZS' ? formatMoney(amount) : `${formatQty(amount)} ${currency}`
}
