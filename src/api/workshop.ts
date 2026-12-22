import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { Employee, Exam, Page, Schemas } from '@/api/types'
import { searchText } from '@/lib/phone'

export type Job = Schemas['app__modules__pos__schemas__JobOut']
export type JobStatus = Schemas['JobStatus']
export type JobStatusBody = Schemas['JobStatusIn']

export const JOB_STATUSES: readonly JobStatus[] = [
  'new',
  'in_progress',
  'out_of_stock',
  'special_order',
  'ready',
  'delivered',
  'cancelled',
]

/** Allowed moves (docs §3, same as the backend's JOB_FLOW): any other move is a 409, so it gets no button. */
export const JOB_FLOW: Record<JobStatus, readonly JobStatus[]> = {
  new: ['in_progress', 'out_of_stock', 'special_order', 'cancelled'],
  in_progress: ['ready', 'out_of_stock', 'special_order', 'cancelled'],
  out_of_stock: ['in_progress', 'ready', 'cancelled'],
  special_order: ['in_progress', 'ready', 'cancelled'],
  ready: ['delivered', 'in_progress'],
  delivered: [],
  cancelled: [],
}

export interface JobFilter {
  branchId: string
  masterId: string
  q?: string
}

export const workshopKeys = {
  all: ['workshop'] as const,
  active: (f: JobFilter) => ['workshop', 'jobs', 'active', f] as const,
  closed: (f: JobFilter, status: JobStatus, limit: number) => ['workshop', 'jobs', status, f, limit] as const,
  masters: (branchId: string) => ['workshop', 'masters', branchId] as const,
  exam: (id: string) => ['workshop', 'exam', id] as const,
}

const params = (f: JobFilter) => ({
  branch_id: f.branchId || undefined,
  master_id: f.masterId || undefined,
  q: searchText(f.q) || undefined,
})

/** Jobs that are still being worked on (every status except delivered/cancelled): the board's first five columns. */
export function useActiveJobs(f: JobFilter, enabled = true) {
  return useQuery({
    queryKey: workshopKeys.active(f),
    enabled,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
    queryFn: async ({ signal }) =>
      (await api.get<Page<Job>>('/workshop/jobs', { signal, params: { ...params(f), active: true, limit: 500 } })).data,
  })
}

/** Delivered or cancelled jobs: their own query (they pile up), shown a page at a time. */
export function useClosedJobs(f: JobFilter, status: JobStatus, limit: number, enabled = true) {
  return useQuery({
    queryKey: workshopKeys.closed(f, status, limit),
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (await api.get<Page<Job>>('/workshop/jobs', { signal, params: { ...params(f), status, limit } })).data,
  })
}

/** Masters (employees with position "master") of a branch, or of every branch the user may see. */
export function useMasters(branchId: string) {
  return useQuery({
    queryKey: workshopKeys.masters(branchId),
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (
        await api.get<Page<Employee>>('/employees', {
          params: { branch_id: branchId || undefined, position: 'master', limit: 500 },
        })
      ).data.items,
  })
}

/** The prescription behind a job. A job card does not carry the customer, the exam does. */
export function useJobExam(examId: string | null) {
  return useQuery({
    queryKey: workshopKeys.exam(examId ?? ''),
    enabled: examId !== null,
    staleTime: 60_000,
    queryFn: async () => (await api.get<Exam>(`/exams/${examId}`)).data,
  })
}

/** Moves a job, or (same status) only changes the master / the note. */
export function useSetJobStatus() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; body: JobStatusBody }) =>
      (await api.post<Job>(`/workshop/jobs/${v.id}/status`, v.body)).data,
    // also on error: a 409 means the job moved meanwhile, show where it really is
    onSettled: () => qc.invalidateQueries({ queryKey: workshopKeys.all }),
  })
}
