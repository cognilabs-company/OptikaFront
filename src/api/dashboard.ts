/**
 * Home dashboard: small read-only queries over existing endpoints (no dashboard API of its own).
 * Each widget is enabled only when the user has the permission its endpoint requires, so a role never
 * triggers a 403. Counts come from the pages' `total` (limit=1: the rows themselves are not needed).
 */
import { useQueries, useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { api } from '@/api/client'
import { kpiBranchRow, kpiSellerRow } from '@/api/kpi'
import type { Order, Page, SalesRow, Schemas, Session } from '@/api/types'

const FRESH = 30_000 // the home page is glanced at, not watched: half a minute is fresh enough
const POLL = 60_000 // spec §1: every block refreshes by itself once a minute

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
    refetchInterval: POLL,
  })
}

/** Money taken at the tills vs sales put on credit (nasiya) for a period of one branch. */
export function useBranchPayments(branchId: string | undefined, from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'payments', branchId, from, to],
    queryFn: async ({ signal }) =>
      (
        await api.get<Schemas['PaymentsSummary']>('/reports/payments', {
          signal,
          params: { date_from: from, date_to: to, branch_id: branchId },
        })
      ).data,
    enabled: enabled && Boolean(branchId),
    staleTime: FRESH,
    refetchInterval: POLL,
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
    refetchInterval: POLL,
  })
}

/** Pre-orders of a branch in one state, newest first (a few rows for the list, `total` for the count). */
export function usePreorders(
  branchId: string | undefined,
  status: 'preorder_open' | 'preorder_ready',
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['dashboard', 'preorders', branchId, status],
    queryFn: async ({ signal }) =>
      (await api.get<Page<Order>>('/pos/orders', { signal, params: { branch_id: branchId, status, limit: 5 } })).data,
    enabled: enabled && Boolean(branchId),
    staleTime: FRESH,
    refetchInterval: POLL,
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
      refetchInterval: POLL,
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
      refetchInterval: POLL,
    })),
  })
}

/** kpi.read_all: today's revenue per branch with the payment split (api/kpi.ts row shape, polled here). */
export function useBranchRevenueToday(day: string, enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'kpi-branches', day],
    queryFn: async ({ signal }) =>
      z
        .array(kpiBranchRow)
        .parse((await api.get('/kpi/branches', { signal, params: { date_from: day, date_to: day } })).data),
    enabled,
    staleTime: FRESH,
    refetchInterval: POLL,
  })
}

/** Seller rows for a period (kpi.read_all: everyone in the user's branches; kpi.read_own: the backend returns only the user's row). */
export function useSellerRanking(from: string, to: string, enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'kpi-sellers', from, to],
    queryFn: async ({ signal }) =>
      z
        .array(kpiSellerRow)
        .parse((await api.get('/kpi/sellers', { signal, params: { date_from: from, date_to: to } })).data),
    enabled,
    staleTime: FRESH,
    refetchInterval: POLL,
  })
}

type Job = Schemas['app__modules__pos__schemas__JobOut']
/** Unfinished jobs of a branch, earliest due first; the caller picks the overdue ones (due_date < today, not ready). */
export function useActiveJobs(branchId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'jobs-active', branchId],
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Job>>('/workshop/jobs', {
          signal,
          params: { branch_id: branchId, active: true, limit: 200 },
        })
      ).data,
    enabled: enabled && Boolean(branchId),
    staleTime: FRESH,
    refetchInterval: POLL,
  })
}

/** Cash / bank accounts of a branch with their balances. */
export function useBranchAccounts(branchId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'accounts', branchId],
    queryFn: async ({ signal }) =>
      (await api.get<Schemas['FinAccountOut'][]>('/treasury/accounts', { signal, params: { branch_id: branchId } }))
        .data,
    enabled: enabled && Boolean(branchId),
    staleTime: FRESH,
    refetchInterval: POLL,
  })
}

/** How many messages the worker could not send (count only). */
export function useFailedNotifications(enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'notifications-failed'],
    queryFn: async ({ signal }) =>
      countOnly.parse((await api.get('/crm/notifications', { signal, params: { status: 'failed', limit: 1 } })).data)
        .total,
    enabled,
    staleTime: FRESH,
    refetchInterval: POLL,
  })
}

/** Transfers of a branch in one status (count only, limit=1). */
export function useTransferCount(branchId: string | undefined, status: 'sent' | 'draft', enabled: boolean) {
  return useQuery({
    queryKey: ['dashboard', 'transfers', branchId, status],
    queryFn: async ({ signal }) =>
      countOnly.parse(
        (await api.get('/transfers', { signal, params: { branch_id: branchId, status, limit: 1 } })).data,
      ).total,
    enabled: enabled && Boolean(branchId),
    staleTime: FRESH,
    refetchInterval: POLL,
  })
}

/** Purchase orders of a branch in one status (count only, limit=1). */
export function usePurchaseOrderCount(
  branchId: string | undefined,
  status: 'confirmed' | 'partial',
  enabled: boolean,
) {
  return useQuery({
    queryKey: ['dashboard', 'purchase-orders', branchId, status],
    queryFn: async ({ signal }) =>
      countOnly.parse(
        (await api.get('/purchase-orders', { signal, params: { branch_id: branchId, status, limit: 1 } })).data,
      ).total,
    enabled: enabled && Boolean(branchId),
    staleTime: FRESH,
    refetchInterval: POLL,
  })
}
