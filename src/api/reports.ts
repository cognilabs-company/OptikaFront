import { useQuery } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { AbcRow, DeadStockRow, SalesRow, ValuationRow } from '@/api/types'

export type SalesBy = 'product' | 'variant' | 'category' | 'brand' | 'branch' | 'seller' | 'day' | 'month'
export type ValuationBy = 'branch' | 'category' | 'product' | 'location'

export interface Period {
  dateFrom: string
  dateTo: string
  branchId: string // the page's own filter; '' = the branches ticked in the menu
  branchIds: string[] // what to ask for; [] = all of the user's branches
}

type Params = Record<string, string | number | string[] | undefined>

/** Drops empty filters: the backend then applies its defaults / the user's branch scope. */
function clean(p: Params): Params {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v !== undefined))
}

function useReport<T>(path: string, params: Params, enabled = true) {
  const p = clean(params)
  return useQuery({
    queryKey: ['reports', path, p],
    queryFn: async ({ signal }) => (await api.get<T[]>(path, { params: p, signal })).data,
    enabled,
    staleTime: 15_000, // "Bugun" should follow the sales
  })
}

/**
 * Excel export link. A plain GET: the httpOnly session cookie goes with it and the CSRF guard only covers
 * writes, so a normal download link works.
 */
export function xlsxUrl(path: string, params: Params): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(clean(params))) for (const x of [v].flat()) q.append(k, String(x))
  q.set('format', 'xlsx')
  return `/api/v1${path}?${q.toString()}`
}

const period = (p: Period): Params => ({ date_from: p.dateFrom, date_to: p.dateTo, branch_id: p.branchIds })

export const salesParams = (p: Period, by: SalesBy, categoryId: string): Params => ({
  ...period(p),
  by,
  category_id: categoryId,
})
export const abcParams = (p: Period): Params => period(p)
export const deadStockParams = (branchIds: string[], days: number): Params => ({ branch_id: branchIds, days })
export const valuationParams = (branchIds: string[], by: ValuationBy): Params => ({ branch_id: branchIds, by })

export const useSalesReport = (params: Params, enabled: boolean) =>
  useReport<SalesRow>('/reports/sales', params, enabled)
export const useAbcReport = (params: Params, enabled: boolean) => useReport<AbcRow>('/reports/abc', params, enabled)
export const useDeadStock = (params: Params) => useReport<DeadStockRow>('/reports/dead-stock', params)
export const useValuation = (params: Params, enabled: boolean) =>
  useReport<ValuationRow>('/reports/stock-valuation', params, enabled)
