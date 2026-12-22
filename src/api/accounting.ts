/**
 * Accounting API. `partner-statement` and `profit-loss` have no response model in the OpenAPI schema
 * (docs/FRONTEND_QOLGAN_EKRANLAR.md §0), so their shapes below follow the spec §6 and the backend service, and
 * every response is validated at runtime (a drift fails loudly, never silently). Decimals arrive as strings.
 */
import { keepPreviousData, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { api } from '@/api/client'
import { httpStatus } from '@/api/errors'
import type { Doctor, Employee, Page, Schemas } from '@/api/types'
import { clean } from '@/features/accounting/helpers'
import { formatPhone } from '@/lib/phone'

export type GlAccount = Schemas['AccountOut']
export type GlAccountIn = Schemas['AccountIn']
export type AccountType = Schemas['AccountType']
export type Journal = Schemas['JournalOut']
export type Entry = Schemas['EntryOut']
export type EntryStatus = Schemas['EntryStatus']
export type EntryIn = Schemas['EntryIn']
export type EntryLineIn = Schemas['app__modules__accounting__schemas__LineIn']
export type TrialRow = Schemas['TrialRow']
export type PartnerBalance = Schemas['PartnerBalance']
export type Rate = Schemas['RateOut']
export type RateIn = Schemas['RateIn']
export type InterBranchBalance = Schemas['InterBranchBalance']

const dec = z.union([z.string(), z.number()]).transform(String)

/** Akt sverki / commission history / (shape shared by both). */
export const statementSchema = z.object({
  opening: dec,
  lines: z.array(
    z.object({
      date: z.string(),
      number: z.string().nullable().optional(),
      ref: z.string().nullable().optional(),
      debit: dec,
      credit: dec,
      balance: dec,
    }),
  ),
  debit: dec,
  credit: dec,
  closing: dec,
})
export type Statement = z.infer<typeof statementSchema>

const plValues = {
  revenue: dec,
  cogs: dec,
  selling: dec,
  admin: dec,
  commission: dec,
  other_income: dec,
  other_expense: dec,
  tax: dec,
  unclassified: dec,
  gross_profit: dec,
  operating_profit: dec,
  net_profit: dec,
  gross_margin_pct: dec.nullable(),
}
export const profitLossSchema = z.object({
  date_from: z.string(),
  date_to: z.string(),
  sections: z.array(z.object({ key: z.string(), title: z.string(), accounts: z.array(z.string()) })),
  total: z.object(plValues),
  branches: z.array(z.object({ branch_id: z.string().nullable(), branch: z.string(), ...plValues })),
})
export type ProfitLoss = z.infer<typeof profitLossSchema>
export type PlValues = ProfitLoss['total']

export const accountingKeys = { all: ['accounting'] as const }

export const useGlAccounts = () =>
  useQuery({
    queryKey: ['accounting', 'accounts'],
    queryFn: async ({ signal }) => (await api.get<GlAccount[]>('/accounting/accounts', { signal })).data,
    staleTime: 60_000,
  })

export const useJournals = () =>
  useQuery({
    queryKey: ['accounting', 'journals'],
    queryFn: async ({ signal }) => (await api.get<Journal[]>('/accounting/journals', { signal })).data,
    staleTime: 5 * 60_000,
  })

export function useSaveGlAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: GlAccountIn }) =>
      (id ? await api.put<GlAccount>(`/accounting/accounts/${id}`, body) : await api.post<GlAccount>('/accounting/accounts', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: accountingKeys.all }),
  })
}

export interface EntryFilters {
  journalId: string
  branchId: string
  status: string
  dateFrom: string
  dateTo: string
  offset: number
}

export const useEntries = (f: EntryFilters) =>
  useQuery({
    queryKey: ['accounting', 'entries', f],
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Entry>>('/accounting/entries', {
          signal,
          params: clean({ journal_id: f.journalId, branch_id: f.branchId, status: f.status, date_from: f.dateFrom, date_to: f.dateTo, limit: 50, offset: f.offset }),
        })
      ).data,
    placeholderData: keepPreviousData,
  })

export function useCreateEntry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: EntryIn) => (await api.post<Entry>('/accounting/entries', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: accountingKeys.all }),
  })
}

export function useEntryAction(action: 'post' | 'reverse') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await api.post<Entry>(`/accounting/entries/${id}/${action}`)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: accountingKeys.all })
      await qc.invalidateQueries({ queryKey: ['treasury'] })
    },
  })
}

export const useTrialBalance = (p: { dateFrom: string; dateTo: string; branchId: string }, enabled: boolean) =>
  useQuery({
    queryKey: ['accounting', 'trial', p],
    queryFn: async ({ signal }) =>
      (await api.get<TrialRow[]>('/accounting/trial-balance', { signal, params: clean({ date_from: p.dateFrom, date_to: p.dateTo, branch_id: p.branchId }) })).data,
    enabled,
  })

export const usePartnerBalances = (p: { account: string; partnerType: string; branchId: string }) =>
  useQuery({
    queryKey: ['accounting', 'partner-balances', p],
    queryFn: async ({ signal }) =>
      (await api.get<PartnerBalance[]>('/accounting/partner-balances', { signal, params: clean({ account: p.account, partner_type: p.partnerType, branch_id: p.branchId }) })).data,
  })

export interface StatementParams {
  account: string
  partnerType: string
  partnerId: string
  dateFrom: string
  dateTo: string
  branchId: string
}
export const statementApiParams = (p: StatementParams) =>
  clean({ account: p.account, partner_type: p.partnerType, partner_id: p.partnerId, date_from: p.dateFrom, date_to: p.dateTo, branch_id: p.branchId }) as Record<string, string>

export const usePartnerStatement = (p: StatementParams, enabled: boolean) =>
  useQuery({
    queryKey: ['accounting', 'partner-statement', p],
    queryFn: async ({ signal }) =>
      statementSchema.parse((await api.get('/accounting/partner-statement', { signal, params: statementApiParams(p) })).data),
    enabled,
  })

export const useProfitLoss = (p: { dateFrom: string; dateTo: string; branchId: string }, enabled: boolean) =>
  useQuery({
    queryKey: ['accounting', 'profit-loss', p],
    queryFn: async ({ signal }) =>
      profitLossSchema.parse((await api.get('/accounting/profit-loss', { signal, params: clean({ date_from: p.dateFrom, date_to: p.dateTo, branch_id: p.branchId }) })).data),
    enabled,
  })

export const useRates = (currency: string) =>
  useQuery({
    queryKey: ['accounting', 'rates', currency],
    queryFn: async ({ signal }) => (await api.get<Rate[]>('/accounting/rates', { signal, params: clean({ currency }) })).data,
  })

export function useAddRate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: RateIn) => (await api.post<Rate>('/accounting/rates', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['accounting', 'rates'] }),
  })
}

export const useInterBranchBalances = () =>
  useQuery({
    queryKey: ['accounting', 'interbranch'],
    queryFn: async ({ signal }) => (await api.get<InterBranchBalance[]>('/transfers/balances', { signal })).data,
  })

// ---- partners (the party of a ledger line): customer, supplier, doctor, employee, branch
export const PARTNER_TYPES = ['customer', 'supplier', 'doctor', 'employee', 'branch'] as const
export type PartnerType = (typeof PARTNER_TYPES)[number]

export interface PartnerOption {
  value: string
  label: string
}

/** Options for a partner Select. Customers are searched by text (there can be thousands); the rest are short lists. */
export function usePartnerOptions(type: string, q: string) {
  return useQuery({
    queryKey: ['accounting', 'partner-options', type, q],
    enabled: type !== '' && (type !== 'customer' || q.length >= 2),
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<PartnerOption[]> => {
      if (type === 'customer') {
        const r = await api.get<Page<Schemas['CustomerOut']>>('/customers', { signal, params: { q, limit: 20 } })
        return r.data.items.map((c) => ({ value: c.id, label: c.phone ? `${c.full_name} · ${formatPhone(c.phone)}` : c.full_name }))
      }
      if (type === 'supplier') {
        const r = await api.get<Page<Schemas['SupplierOut']>>('/suppliers', { signal, params: { limit: 200 } })
        return r.data.items.map((s) => ({ value: s.id, label: s.name }))
      }
      if (type === 'doctor') {
        const r = await api.get<Doctor[]>('/doctors', { signal })
        return r.data.map((d) => ({ value: d.id, label: d.full_name }))
      }
      if (type === 'employee') {
        const r = await api.get<Page<Employee>>('/employees', { signal, params: { limit: 200 } })
        return r.data.items.map((e) => ({ value: e.id, label: e.full_name }))
      }
      const r = await api.get<Schemas['BranchOut'][]>('/branches', { signal })
      return r.data.map((b) => ({ value: b.id, label: b.name }))
    },
  })
}

/** Name of each partner id (for tables). Customers are fetched one by one; the rest come from their short lists. */
export function usePartnerNames(type: string, ids: string[]): (id: string | null) => string {
  const customers = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['accounting', 'partner-name', 'customer', id],
      queryFn: async ({ signal }: { signal: AbortSignal }) =>
        (await api.get<Schemas['CustomerOut']>(`/customers/${id}`, { signal })).data.full_name,
      enabled: type === 'customer',
      staleTime: 10 * 60_000,
    })),
  })
  const list = usePartnerOptions(type === 'customer' ? '' : type, '')
  return (id) => {
    if (!id) return '—'
    if (type === 'customer') {
      const q = customers[ids.indexOf(id)]
      if (q?.isError) return httpStatus(q.error) === 403 ? "Ismni ko'rishga ruxsat yo'q" : 'Ismi yuklanmadi'
      return q?.data ?? '…'
    }
    return list.data?.find((o) => o.value === id)?.label ?? (list.isPending ? '…' : '—')
  }
}
