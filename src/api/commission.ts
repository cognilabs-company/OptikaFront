/**
 * Commission API. `GET /commission/history` has no response model in the OpenAPI schema (spec §0); it is validated
 * at runtime with the same zod shape as the partner statement (positive amounts mean "we owe the person").
 * KPI hooks live in api/kpi.ts.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { statementSchema } from '@/api/accounting'
import { api } from '@/api/client'
import type { Page, Schemas } from '@/api/types'
import { clean } from '@/features/accounting/helpers'
import { todayIso } from '@/lib/dates'

export type CommissionRole = Schemas['CommissionRole']
export type CommissionBase = Schemas['CommissionBase']
export type Rule = Schemas['RuleOut']
export type RuleIn = Schemas['RuleIn']
export type RuleChange = Schemas['RuleChange']
export type RunSummary = Schemas['RunListOut']
export type RunResult = Schemas['RunOut']
export type Accrual = Schemas['AccrualOut']
export type CommissionBalance = Schemas['app__modules__commission__schemas__BalanceOut']
export type Payout = Schemas['PayoutOut']
export type PayoutIn = Schemas['PayoutIn']

export const commissionKeys = { all: ['commission'] as const }

export const useRules = (role: string, personal?: boolean, doctorId?: string) =>
  useQuery({
    queryKey: ['commission', 'rules', role, personal, doctorId],
    // the backend caps a page at 200 rules; every version of a rule is a row
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Rule>>('/commission/rules', {
          signal,
          params: clean({
            role,
            personal: personal === undefined ? undefined : String(personal),
            doctor_id: doctorId,
            limit: 200,
          }),
        })
      ).data,
  })

/** The master rules in force today (needs `commission.read`). */
export function useActiveMasterRules(enabled: boolean) {
  const day = todayIso()
  return useQuery({
    queryKey: ['commission', 'rules', 'master', 'active', day],
    enabled,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Rule>>('/commission/rules', {
          signal,
          params: { role: 'master', active_on: day, limit: 500 },
        })
      ).data.items,
  })
}

export function useCreateRule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: RuleIn) => (await api.post<Rule>('/commission/rules', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: commissionKeys.all }),
  })
}

export function useChangeRule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: RuleChange }) =>
      (await api.post<Rule>(`/commission/rules/${id}/change`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: commissionKeys.all }),
  })
}

/** `valid_to` is the last day the rule works. Refused: the rules are read again, they were not what the user saw. */
export function useStopRule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, valid_to }: { id: string } & Schemas['RuleStop']) =>
      (await api.post<Rule>(`/commission/rules/${id}/stop`, { valid_to })).data,
    // not awaited: the window closes before the list shows the rule as already stopped
    onSettled: () => void qc.invalidateQueries({ queryKey: commissionKeys.all }),
  })
}

/** Only a rule with `can_delete`; the server refuses any other (409). */
export function useDeleteRule() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.delete(`/commission/rules/${id}`),
    onSettled: () => qc.invalidateQueries({ queryKey: commissionKeys.all }),
  })
}

export const useRuns = (offset: number) =>
  useQuery({
    queryKey: ['commission', 'runs', offset],
    queryFn: async ({ signal }) =>
      (await api.get<Page<RunSummary>>('/commission/runs', { signal, params: { limit: 50, offset } })).data,
    placeholderData: keepPreviousData,
  })

/** dry_run=true only previews (nothing is written); false writes the accruals. */
export function useRunCommission() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: { date_to: string; dry_run: boolean }) =>
      (await api.post<RunResult>('/commission/runs', body)).data,
    onSuccess: (r) => (r.dry_run ? undefined : qc.invalidateQueries({ queryKey: commissionKeys.all })),
  })
}

export interface AccrualFilters {
  role: string
  beneficiaryId: string
  branchIds: string[]
  dateFrom: string
  dateTo: string
  offset: number
}
const accrualParams = (f: Omit<AccrualFilters, 'offset'>) =>
  clean({
    role: f.role,
    beneficiary_id: f.beneficiaryId,
    branch_id: f.branchIds,
    date_from: f.dateFrom,
    date_to: f.dateTo,
  })
export const useAccruals = (f: AccrualFilters) =>
  useQuery({
    queryKey: ['commission', 'accruals', f],
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Accrual>>('/commission/accruals', {
          signal,
          params: { ...accrualParams(f), limit: 50, offset: f.offset },
        })
      ).data,
    placeholderData: keepPreviousData,
  })

export type AccrualSummaryRow = Schemas['AccrualSummaryRow']
/** Accruals summed per person × role × branch × month (or day): the grouped view. */
export const useAccrualSummary = (f: Omit<AccrualFilters, 'offset'> & { period: 'month' | 'day' }, enabled: boolean) =>
  useQuery({
    queryKey: ['commission', 'accruals-summary', f],
    queryFn: async ({ signal }) =>
      (
        await api.get<AccrualSummaryRow[]>('/commission/accruals/summary', {
          signal,
          params: { ...accrualParams(f), period: f.period },
        })
      ).data,
    enabled,
    placeholderData: keepPreviousData,
  })

export const useCommissionBalances = (p: { beneficiaryType: string; branchIds: string[] }) =>
  useQuery({
    queryKey: ['commission', 'balances', p],
    queryFn: async ({ signal }) =>
      (
        await api.get<CommissionBalance[]>('/commission/balances', {
          signal,
          params: clean({ beneficiary_type: p.beneficiaryType, branch_id: p.branchIds }),
        })
      ).data,
  })

export const usePayouts = (offset: number) =>
  useQuery({
    queryKey: ['commission', 'payouts', offset],
    queryFn: async ({ signal }) =>
      (await api.get<Page<Payout>>('/commission/payouts', { signal, params: { limit: 50, offset } })).data,
    placeholderData: keepPreviousData,
  })

export function usePay() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: PayoutIn) => (await api.post<Payout>('/commission/payouts', body)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: commissionKeys.all })
      await qc.invalidateQueries({ queryKey: ['treasury'] })
      await qc.invalidateQueries({ queryKey: ['accounting'] })
    },
  })
}

export interface HistoryParams {
  beneficiaryType: string
  beneficiaryId: string
  dateFrom: string
  dateTo: string
}
export const historyApiParams = (p: HistoryParams) => ({
  beneficiary_type: p.beneficiaryType,
  beneficiary_id: p.beneficiaryId,
  date_from: p.dateFrom,
  date_to: p.dateTo,
})

export const useCommissionHistory = (p: HistoryParams, enabled: boolean) =>
  useQuery({
    queryKey: ['commission', 'history', p],
    queryFn: async ({ signal }) =>
      statementSchema.parse((await api.get('/commission/history', { signal, params: historyApiParams(p) })).data),
    enabled,
  })
