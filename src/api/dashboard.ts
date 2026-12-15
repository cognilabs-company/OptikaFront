/**
 * Home dashboard: small read-only queries over existing endpoints (no dashboard API of its own).
 * Each widget is enabled only when the user has the permission its endpoint requires, so a role never
 * triggers a 403. Counts come from the pages' `total` (limit=1: the rows themselves are not needed).
 */
import { useQueries, useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { api } from '@/api/client'
import type { Order, Page, SalesRow, Session } from '@/api/types'

const FRESH = 30_000 // the home page is glanced at, not watched: half a minute is fresh enough

/** Today's (or a period's) sales of one branch, grouped by branch: at most one row. */
export function useBranchSales(branchId: string | undefined, from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'sales', branchId, from, to],
    queryFn: async ({ signal }) =>
      (
        await api.get<SalesRow[]>('/reports/sales', {
          signal,
          params: { by: 'branch', date_from: from, date_to: to, branch_id: branchId },
        })
      ).data,
    enabled: enabled && Boolean(branchId),
    staleTime: FRESH,
  })
}

/** Open till sessions the user may see (the backend scopes them to the user's branches). */
export function useOpenSessions(enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'sessions-open'],
    queryFn: async ({ signal }) =>
      (await api.get<Page<Session>>('/pos/sessions', { signal, params: { status: 'open', limit: 100 } })).data,
    enabled,
    staleTime: FRESH,
  })
}

/** Pre-orders of a branch in one state, newest first (a few rows for the list, `total` for the count). */
export function usePreorders(branchId: string | undefined, status: 'preorder_open' | 'preorder_ready', enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'preorders', branchId, status],
    queryFn: async ({ signal }) =>
      (await api.get<Page<Order>>('/pos/orders', { signal, params: { branch_id: branchId, status, limit: 5 } })).data,
    enabled: enabled && Boolean(branchId),
    staleTime: FRESH,
  })
}

export const JOB_STAGES = [
  { status: 'new', label: 'Yangi' },
  { status: 'in_progress', label: 'Ishda' },
  { status: 'out_of_stock', label: "Tovar yo'q" },
  { status: 'special_order', label: 'Maxsus buyurtma' },
  { status: 'ready', label: 'Tayyor' },
] as const

const countOnly = z.object({ total: z.number() }) // only the count is read; the endpoints return {items, total, …}

/** Workshop jobs per stage of a branch (counts only). */
export function useJobCounts(branchId: string | undefined, enabled: boolean) {
  return useQueries({
    queries: JOB_STAGES.map((s) => ({
      queryKey: ['dashboard', 'jobs', branchId, s.status],
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        countOnly.parse(
          (await api.get('/workshop/jobs', { signal, params: { branch_id: branchId, status: s.status, limit: 1 } }))
            .data,
        ).total,
      enabled: enabled && Boolean(branchId),
      staleTime: FRESH,
    })),
  })
}

export const LENS_BUCKETS = [
  { bucket: 'overdue', label: "Muddati o'tgan" },
  { bucket: 'today', label: 'Bugun tugaydi' },
  { bucket: 'week', label: '7 kun ichida' },
] as const

/** Contact-lens reminders of a branch for the call-center (counts only). */
export function useLensCounts(branchId: string | undefined, enabled: boolean) {
  return useQueries({
    queries: LENS_BUCKETS.map((b) => ({
      queryKey: ['dashboard', 'lenses', branchId, b.bucket],
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        countOnly.parse(
          (await api.get('/crm/lenses', { signal, params: { bucket: b.bucket, branch_id: branchId, limit: 1 } })).data,
        ).total,
      enabled: enabled && Boolean(branchId),
      staleTime: FRESH,
    })),
  })
}
