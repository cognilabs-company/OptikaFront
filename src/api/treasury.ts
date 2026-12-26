/**
 * Treasury API. The account statement and the two reports have no response model in the OpenAPI schema
 * (docs/FRONTEND_QOLGAN_EKRANLAR.md §0): their shapes follow the spec §7 and the backend service and are validated
 * at runtime with zod. Money arrives as decimal strings.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { api } from '@/api/client'
import type { Page, Schemas } from '@/api/types'
import { clean } from '@/features/accounting/helpers'

export type FinAccount = Schemas['FinAccountOut']
export type FinAccountIn = Schemas['FinAccountIn']
export type FinAccountType = Schemas['FinAccountType']
export type TxCategory = Schemas['app__modules__treasury__schemas__CategoryOut']
export type TxCategoryIn = Schemas['app__modules__treasury__schemas__CategoryIn']
export type Tx = Schemas['TxOut']
export type TxIn = Schemas['TxIn']
export type FlowType = Schemas['FlowType']
export type DocStatus = Schemas['DocStatus']
export type FinTransfer = Schemas['app__modules__treasury__schemas__TransferOut']
export type FinTransferIn = Schemas['app__modules__treasury__schemas__TransferIn']

const dec = z.union([z.string(), z.number()]).transform(String)

export const accountStatementSchema = z.object({
  account: z.string(),
  currency: z.string(),
  opening: dec,
  in: dec,
  out: dec,
  closing: dec,
  lines: z.array(
    z.object({
      date: z.string(),
      number: z.string().nullable().optional(),
      ref: z.string().nullable().optional(),
      source_type: z.string().nullable().optional(),
      in: dec,
      out: dec,
      balance: dec,
    }),
  ),
})
export type AccountStatement = z.infer<typeof accountStatementSchema>

export const cashFlowSchema = z.object({
  date_from: z.string(),
  date_to: z.string(),
  in: dec,
  out: dec,
  net: dec,
  rows: z.array(z.object({ source: z.string(), name: z.string(), in: dec, out: dec, net: dec })),
})
export type CashFlow = z.infer<typeof cashFlowSchema>

export const incomeExpenseSchema = z.array(
  z.object({
    type: z.enum(['income', 'expense']),
    key: z.string().nullable(),
    name: z.string().nullable(),
    amount: dec,
    count: z.number(),
  }),
)
export type IncomeExpenseRow = z.infer<typeof incomeExpenseSchema>[number]

export const treasuryKeys = { all: ['treasury'] as const }

export const useFinAccounts = (branchId = '', enabled = true) =>
  useQuery({
    queryKey: ['treasury', 'accounts', branchId],
    queryFn: async ({ signal }) => (await api.get<FinAccount[]>('/treasury/accounts', { signal, params: clean({ branch_id: branchId }) })).data,
    enabled,
  })

export function useSaveFinAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: FinAccountIn }) =>
      (id ? await api.put<FinAccount>(`/treasury/accounts/${id}`, body) : await api.post<FinAccount>('/treasury/accounts', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: treasuryKeys.all }),
  })
}

export const useAccountStatement = (p: { id: string; dateFrom: string; dateTo: string }, enabled: boolean) =>
  useQuery({
    queryKey: ['treasury', 'statement', p],
    queryFn: async ({ signal }) =>
      accountStatementSchema.parse((await api.get(`/treasury/accounts/${p.id}/statement`, { signal, params: { date_from: p.dateFrom, date_to: p.dateTo } })).data),
    enabled: enabled && Boolean(p.id),
  })

export const useTxCategories = () =>
  useQuery({
    queryKey: ['treasury', 'categories'],
    queryFn: async ({ signal }) => (await api.get<TxCategory[]>('/treasury/categories', { signal })).data,
    staleTime: 60_000,
  })

export function useSaveTxCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: TxCategoryIn }) =>
      (id ? await api.put<TxCategory>(`/treasury/categories/${id}`, body) : await api.post<TxCategory>('/treasury/categories', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['treasury', 'categories'] }),
  })
}

export interface TxFilters {
  type: string
  status: string
  accountId: string
  categoryId: string
  dateFrom: string
  dateTo: string
  offset: number
}

export const useTransactions = (f: TxFilters) =>
  useQuery({
    queryKey: ['treasury', 'transactions', f],
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Tx>>('/treasury/transactions', {
          signal,
          params: clean({ type: f.type, status: f.status, fin_account_id: f.accountId, category_id: f.categoryId, date_from: f.dateFrom, date_to: f.dateTo, limit: 50, offset: f.offset }),
        })
      ).data,
    placeholderData: keepPreviousData,
  })

export function useCreateTx() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: TxIn) => (await api.post<Tx>('/treasury/transactions', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: treasuryKeys.all }),
  })
}

export function useTxAction(action: 'confirm' | 'cancel') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await api.post<Tx>(`/treasury/transactions/${id}/${action}`)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: treasuryKeys.all })
      await qc.invalidateQueries({ queryKey: ['accounting'] })
    },
  })
}

export const useFinTransfers = (f: { status: string; accountId: string; offset: number }) =>
  useQuery({
    queryKey: ['treasury', 'transfers', f],
    queryFn: async ({ signal }) =>
      (await api.get<Page<FinTransfer>>('/treasury/transfers', { signal, params: clean({ status: f.status, account_id: f.accountId, limit: 50, offset: f.offset }) })).data,
    placeholderData: keepPreviousData,
  })

export function useCreateFinTransfer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: FinTransferIn) => (await api.post<FinTransfer>('/treasury/transfers', body)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: treasuryKeys.all })
      await qc.invalidateQueries({ queryKey: ['accounting'] })
    },
  })
}

export function useFinTransferAction(action: 'confirm' | 'cancel') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await api.post<FinTransfer>(`/treasury/transfers/${id}/${action}`)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: treasuryKeys.all })
      await qc.invalidateQueries({ queryKey: ['accounting'] })
    },
  })
}

export const useCashFlow = (p: { dateFrom: string; dateTo: string; branchIds: string[] }, enabled: boolean) =>
  useQuery({
    queryKey: ['treasury', 'cash-flow', p],
    queryFn: async ({ signal }) =>
      cashFlowSchema.parse((await api.get('/treasury/reports/cash-flow', { signal, params: clean({ date_from: p.dateFrom, date_to: p.dateTo, branch_id: p.branchIds }) })).data),
    enabled,
  })

export type IncomeExpenseBy = 'category' | 'branch' | 'month'
export const useIncomeExpense = (p: { dateFrom: string; dateTo: string; branchIds: string[]; by: IncomeExpenseBy }, enabled: boolean) =>
  useQuery({
    queryKey: ['treasury', 'income-expense', p],
    queryFn: async ({ signal }) =>
      incomeExpenseSchema.parse((await api.get('/treasury/reports/income-expense', { signal, params: { date_from: p.dateFrom, date_to: p.dateTo, branch_id: p.branchIds, by: p.by } })).data),
    enabled,
  })
