import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { Exam, Page, Schemas } from '@/api/types'

export type CustomerFull = Schemas['CustomerOut']
// Omit credit_limit when left empty so backend applies customer.default_credit_limit (G4)
export type CustomerCreate = Omit<Schemas['CustomerIn'], 'credit_limit'> & { credit_limit?: number | string }
export type CustomerPatch = Schemas['CustomerUpdate']
export type Region = Schemas['RegionOut']
export type District = Schemas['DistrictOut']
export type DoctorRow = Schemas['DoctorOut']
export type DoctorBody = Schemas['DoctorIn']
export type CallLog = Schemas['CallLogOut']
export type CallStatus = Schemas['CallStatus']

export const CUSTOMERS_PAGE = 30

export interface CustomerFilter {
  q: string
  districtId: string
  birthdayFrom: string
  birthdayTo: string
  offset: number
}

export const customerKeys = {
  all: ['customers'] as const,
  list: (f: CustomerFilter) => ['customers', 'list', f] as const,
  one: (id: string) => ['customers', 'one', id] as const,
  exams: (id: string) => ['customers', 'exams', id] as const,
  orders: (id: string, offset: number) => ['customers', 'orders', id, offset] as const,
  calls: (id: string, offset: number) => ['customers', 'calls', id, offset] as const,
  regions: ['customers', 'regions'] as const,
  districts: ['customers', 'districts'] as const,
  doctors: (f: { q: string; active: boolean | null; branchId?: string }) => ['customers', 'doctors', f] as const,
}

export function useCustomerList(f: CustomerFilter) {
  return useQuery({
    queryKey: customerKeys.list(f),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<CustomerFull>>('/customers', {
          signal,
          params: {
            q: f.q || undefined,
            district_id: f.districtId || undefined,
            birthday_from: f.birthdayFrom || undefined,
            birthday_to: f.birthdayTo || undefined,
            limit: CUSTOMERS_PAGE,
            offset: f.offset,
          },
        })
      ).data,
  })
}

export function useCustomerOne(id: string | undefined) {
  return useQuery({
    queryKey: customerKeys.one(id ?? ''),
    queryFn: async () => (await api.get<CustomerFull>(`/customers/${id}`)).data,
    enabled: Boolean(id),
  })
}

export function useCreateCustomerFull() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: CustomerCreate) => (await api.post<CustomerFull>('/customers', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: customerKeys.all }),
  })
}

export function useUpdateCustomer(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: CustomerPatch) => (await api.patch<CustomerFull>(`/customers/${id}`, body)).data,
    onSuccess: (c) => {
      qc.setQueryData(customerKeys.one(id), c)
      void qc.invalidateQueries({ queryKey: customerKeys.all })
    },
  })
}

export function useRegions() {
  return useQuery({
    queryKey: customerKeys.regions,
    queryFn: async () => (await api.get<Region[]>('/regions')).data,
    staleTime: 10 * 60_000,
  })
}

/** Every district (the backend filters by region_id; the form filters the loaded list by region). */
export function useDistricts() {
  return useQuery({
    queryKey: customerKeys.districts,
    queryFn: async () => (await api.get<District[]>('/districts')).data,
    staleTime: 10 * 60_000,
  })
}

/** All exams of a customer, newest first (cancelled ones included: this is the customer's history). */
export function useCustomerExamHistory(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: customerKeys.exams(id ?? ''),
    queryFn: async () => (await api.get<Exam[]>(`/customers/${id}/exams`)).data,
    enabled: Boolean(id) && enabled,
  })
}

export const CUSTOMER_SUB_PAGE = 20

export function useCustomerOrders(id: string | undefined, offset: number, enabled: boolean) {
  return useQuery({
    queryKey: customerKeys.orders(id ?? '', offset),
    placeholderData: keepPreviousData,
    enabled: Boolean(id) && enabled,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Schemas['OrderOut']>>('/pos/orders', {
          signal,
          params: { customer_id: id, limit: CUSTOMER_SUB_PAGE, offset },
        })
      ).data,
  })
}

export function useCustomerCalls(id: string | undefined, offset: number, enabled: boolean) {
  return useQuery({
    queryKey: customerKeys.calls(id ?? '', offset),
    placeholderData: keepPreviousData,
    enabled: Boolean(id) && enabled,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<CallLog>>(`/crm/customers/${id}/calls`, {
          signal,
          params: { limit: CUSTOMER_SUB_PAGE, offset },
        })
      ).data,
  })
}

// ---- doctors (referring, external)

/** active: true / false, or null = both (include_inactive). */
export function useDoctorList(f: { q: string; active: boolean | null; branchId?: string }) {
  return useQuery({
    queryKey: customerKeys.doctors(f),
    queryFn: async ({ signal }) =>
      (
        await api.get<DoctorRow[]>('/doctors', {
          signal,
          params: {
            q: f.q || undefined,
            branch_id: f.branchId || undefined,
            active: f.active ?? undefined,
            include_inactive: f.active === null || undefined,
          },
        })
      ).data,
  })
}

export type DoctorSummary = Schemas['DoctorSummary']

export function useDoctorSummary(doctorId: string | undefined, p: { dateFrom: string; dateTo: string }, enabled = true) {
  return useQuery({
    queryKey: ['customers', 'doctor-summary', doctorId, p] as const,
    enabled: enabled && Boolean(doctorId && p.dateFrom && p.dateTo),
    queryFn: async ({ signal }) =>
      (
        await api.get<DoctorSummary>(`/doctors/${doctorId}/summary`, {
          signal,
          params: { date_from: p.dateFrom, date_to: p.dateTo },
        })
      ).data,
  })
}

export function useSaveDoctor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string | null; body: DoctorBody }) =>
      v.id
        ? (await api.put<DoctorRow>(`/doctors/${v.id}`, v.body)).data
        : (await api.post<DoctorRow>('/doctors', v.body)).data,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customers', 'doctors'] })
      void qc.invalidateQueries({ queryKey: ['pos', 'doctors'] })
    },
  })
}
