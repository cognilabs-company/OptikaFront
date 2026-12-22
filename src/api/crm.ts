/**
 * Call-center API. `GET /crm/lenses` has no response_model (docs/FRONTEND_QOLGAN_EKRANLAR.md §0), so its shape is a
 * zod schema written from the spec (§9) and the backend code, and every response is validated at runtime.
 * Everything else comes from schema.d.ts.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { api } from '@/api/client'
import type { Page, Schemas } from '@/api/types'
import { searchText } from '@/lib/phone'

export type CallStatus = Schemas['CallStatus']
export type LensStatus = Schemas['LensStatus']
export type OutboxStatus = Schemas['OutboxStatus']
export type CallInBody = Schemas['CallIn']
export type Notification = Schemas['NotificationOut']
export type Faq = Schemas['FaqOut']
export type FaqBody = Schemas['FaqIn']

export const LENS_BUCKETS = ['today', 'tomorrow', 'week', 'overdue', 'not_contacted', 'in_stock', 'all'] as const
export type LensBucket = (typeof LENS_BUCKETS)[number]

const dec = z.union([z.string(), z.number()]).transform(String)
const callStatus = z.enum(['none', 'called', 'no_answer', 'refused', 'postponed', 'wrong_number'])
const lensStatus = z.enum(['active', 'replaced', 'returned', 'closed'])

const lensRow = z.object({
  id: z.string(),
  customer_id: z.string(),
  customer: z.string(),
  phone: z.string().nullable(),
  telegram: z.boolean(),
  product: z.string(),
  variant_id: z.string(),
  eye: z.string().nullable(),
  qty: dec,
  branch_id: z.string(),
  purchased_on: z.string(),
  expiry_date: z.string(),
  days_left: z.number(),
  status: lensStatus,
  call_status: callStatus,
  call_note: z.string().nullable(),
  next_call_date: z.string().nullable(),
  reminder_status: z.string(),
  in_stock_qty: dec,
  responsible_id: z.string().nullable(),
})
const lensPage = z.object({ total: z.number(), items: z.array(lensRow) })
export type LensRow = z.infer<typeof lensRow>

export const LENSES_PAGE = 50

export interface LensFilter {
  bucket: LensBucket
  q: string
  branchId: string
  status: LensStatus
  offset: number
}

export const crmKeys = {
  all: ['crm'] as const,
  lenses: (f: LensFilter) => ['crm', 'lenses', f] as const,
  customerLenses: (q: string) => ['crm', 'lenses', 'customer', q] as const,
  notifications: (f: NotificationFilter) => ['crm', 'notifications', f] as const,
  faq: ['crm', 'faq'] as const,
}

async function getLenses(params: Record<string, unknown>, signal?: AbortSignal) {
  const res = await api.get('/crm/lenses', { signal, params })
  return lensPage.parse(res.data)
}

export function useLenses(f: LensFilter) {
  return useQuery({
    queryKey: crmKeys.lenses(f),
    placeholderData: keepPreviousData,
    staleTime: 0,
    queryFn: ({ signal }) =>
      getLenses(
        {
          bucket: f.bucket,
          q: searchText(f.q) || undefined,
          branch_id: f.branchId || undefined,
          status: f.status,
          limit: LENSES_PAGE,
          offset: f.offset,
        },
        signal,
      ),
  })
}

/** A customer's lens purchases (the spec searches by phone: `q` matches name or phone). */
export function useCustomerLenses(q: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: crmKeys.customerLenses(q ?? ''),
    enabled: enabled && Boolean(q),
    queryFn: ({ signal }) => getLenses({ bucket: 'all', q, status: 'active', limit: 100 }, signal),
  })
}

/** Saves the call result of one lens record; the reply is a small object we don't read. */
export function useRecordCall() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; body: CallInBody }) => {
      await api.post(`/crm/lenses/${v.id}/call`, v.body)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: crmKeys.all }),
  })
}

export const NOTIFICATIONS_PAGE = 50

export interface NotificationFilter {
  status: OutboxStatus | ''
  kind: string
  offset: number
}

export function useNotifications(f: NotificationFilter) {
  return useQuery({
    queryKey: crmKeys.notifications(f),
    placeholderData: keepPreviousData,
    staleTime: 0,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Notification>>('/crm/notifications', {
          signal,
          params: { status: f.status || undefined, kind: f.kind || undefined, limit: NOTIFICATIONS_PAGE, offset: f.offset },
        })
      ).data,
  })
}

export function useRetryNotification() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await api.post<Notification>(`/crm/notifications/${id}/retry`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['crm', 'notifications'] }),
  })
}

export function useFaqList(enabled = true) {
  return useQuery({
    queryKey: crmKeys.faq,
    enabled,
    queryFn: async () => (await api.get<Faq[]>('/crm/faq')).data,
  })
}

export function useSaveFaq() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string | null; body: FaqBody }) =>
      v.id ? (await api.put<Faq>(`/crm/faq/${v.id}`, v.body)).data : (await api.post<Faq>('/crm/faq', v.body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: crmKeys.faq }),
  })
}

export function useDeleteFaq() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/crm/faq/${id}`)
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: crmKeys.faq }),
  })
}
