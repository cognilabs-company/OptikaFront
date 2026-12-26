import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { Employee, Order, Page, PayMethod, PaymentRow, PaymentTotals, PosOverview, ShiftRow } from '@/api/types'
import { searchText } from '@/lib/phone'

/** Savdo nuqtasi: read-only lists over every till the user may see (the backend scopes branches). */
export const SALES_PAGE = 25

/** What the status filter asks the backend for (paid / nasiya / return / pre-order / cancelled). */
export type OrderKind = '' | 'paid' | 'debt' | 'return' | 'preorder' | 'cancelled'

export interface SalesOrderFilter {
  branchIds: string[]
  dateFrom: string
  dateTo: string
  sellerId: string
  methodId: string
  kind: OrderKind
  q: string
  offset: number
}

const KIND_PARAMS: Record<OrderKind, Record<string, string | boolean>> = {
  '': {},
  paid: { status: 'paid', order_type: 'sale', has_debt: false },
  debt: { has_debt: true },
  return: { order_type: 'return' },
  preorder: { preorder: true },
  cancelled: { status: 'cancelled' },
}

const keys = {
  orders: (f: SalesOrderFilter) => ['sales', 'orders', f] as const,
  returnsOf: (id: string) => ['sales', 'returns', id] as const,
  shifts: (f: object) => ['sales', 'shifts', f] as const,
  payments: (f: object) => ['sales', 'payments', f] as const,
  totals: (f: object) => ['sales', 'payment-totals', f] as const,
  overview: (branchIds: string[]) => ['sales', 'overview', branchIds] as const,
}

const opt = (v: string) => v || undefined

export function useSalesOrders(f: SalesOrderFilter) {
  return useQuery({
    queryKey: keys.orders(f),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Order>>('/pos/orders', {
          signal,
          params: {
            branch_id: f.branchIds,
            date_from: opt(f.dateFrom),
            date_to: opt(f.dateTo),
            seller_id: opt(f.sellerId),
            method_id: opt(f.methodId),
            q: opt(searchText(f.q)),
            ...KIND_PARAMS[f.kind],
            limit: SALES_PAGE,
            offset: f.offset,
          },
        })
      ).data,
  })
}

/** Returns made against a sale (each is its own document). */
export function useReturnsOf(orderId: string, enabled: boolean) {
  return useQuery({
    queryKey: keys.returnsOf(orderId),
    enabled,
    queryFn: async ({ signal }) =>
      (await api.get<Page<Order>>('/pos/orders', { signal, params: { return_of_id: orderId, limit: 50 } })).data
        .items,
  })
}

export interface ShiftFilter {
  branchIds: string[]
  dateFrom: string
  dateTo: string
  status: '' | 'open' | 'closed'
  offset: number
}

export function useShifts(f: ShiftFilter) {
  return useQuery({
    queryKey: keys.shifts(f),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<ShiftRow>>('/pos/shifts', {
          signal,
          params: {
            branch_id: f.branchIds,
            date_from: opt(f.dateFrom),
            date_to: opt(f.dateTo),
            status: opt(f.status),
            limit: SALES_PAGE,
            offset: f.offset,
          },
        })
      ).data,
  })
}

export interface PaymentFilter {
  branchIds: string[]
  dateFrom: string
  dateTo: string
  methodId: string
  kind: '' | 'payment' | 'deposit' | 'refund' | 'debt_payment'
}

const paymentParams = (f: PaymentFilter) => ({
  branch_id: f.branchIds,
  date_from: opt(f.dateFrom),
  date_to: opt(f.dateTo),
  method_id: opt(f.methodId),
  kind: opt(f.kind),
})

export function usePaymentRows(f: PaymentFilter, offset: number) {
  return useQuery({
    queryKey: keys.payments({ ...f, offset }),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<PaymentRow>>('/pos/payments', {
          signal,
          params: { ...paymentParams(f), limit: SALES_PAGE, offset },
        })
      ).data,
  })
}

/** Totals of the same filter, summed by the backend. */
export function usePaymentTotals(f: PaymentFilter) {
  return useQuery({
    queryKey: keys.totals(f),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (await api.get<PaymentTotals>('/pos/payments/summary', { signal, params: paymentParams(f) })).data,
  })
}

export function usePosOverview(branchIds: string[]) {
  return useQuery({
    queryKey: keys.overview(branchIds),
    queryFn: async ({ signal }) =>
      (await api.get<PosOverview>('/pos/overview', { signal, params: { branch_id: branchIds } })).data,
  })
}

/** Payment methods (shared by every till). */
export function useSaleMethods() {
  return useQuery({
    queryKey: ['sales', 'methods'],
    staleTime: 10 * 60_000,
    queryFn: async ({ signal }) => (await api.get<PayMethod[]>('/pos/methods', { signal })).data,
  })
}

/** Staff for the cashier filter; users without access to the staff list just don't get that filter. */
export function useSalesStaff() {
  return useQuery({
    queryKey: ['sales', 'staff'],
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async ({ signal }) =>
      (await api.get<Page<Employee>>('/employees', { signal, params: { active: true, limit: 500 } })).data.items,
  })
}
