import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { Customer, CustomerIn, Exam, ExamIn, ExamStatus, ExamUpdate, Page } from '@/api/types'
import { searchText } from '@/lib/phone'

export const EXAMS_PAGE = 30

export interface ExamFilter {
  branchIds: string[]
  q: string
  status: ExamStatus | ''
  offset: number
}

export const examKeys = {
  all: ['exams'] as const,
  list: (f: ExamFilter) => ['exams', 'list', f] as const,
  one: (id: string) => ['exams', 'one', id] as const,
}

export function useExams(f: ExamFilter) {
  return useQuery({
    queryKey: examKeys.list(f),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Exam>>('/exams', {
          signal,
          params: {
            branch_id: f.branchIds,
            q: searchText(f.q) || undefined,
            status: f.status || undefined,
            limit: EXAMS_PAGE,
            offset: f.offset,
          },
        })
      ).data,
  })
}

export function useExam(id: string | undefined) {
  return useQuery({
    queryKey: examKeys.one(id ?? ''),
    queryFn: async () => (await api.get<Exam>(`/exams/${id}`)).data,
    enabled: Boolean(id),
    staleTime: 0, // a prescription may have just been confirmed or linked at the till
  })
}

/** The exam lists here and the till's prescription panel read the same data: both are refreshed. */
function useInvalidateExams() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: examKeys.all }),
      qc.invalidateQueries({ queryKey: ['pos', 'exams'] }),
    ])
}

/** Creates a draft exam, or rewrites a draft (only drafts can be edited). */
export function useSaveExam() {
  const qc = useQueryClient()
  const invalidate = useInvalidateExams()
  return useMutation({
    mutationFn: async (v: { id: null; body: ExamIn } | { id: string; body: ExamUpdate }) =>
      v.id === null
        ? (await api.post<Exam>('/exams', v.body)).data
        : (await api.patch<Exam>(`/exams/${v.id}`, v.body)).data,
    onSuccess: (exam) => {
      qc.setQueryData(examKeys.one(exam.id), exam)
      void invalidate() // not awaited: the caller's next step (confirm, navigate) must not wait for refetches
    },
    onError: () => invalidate(), // e.g. 409: confirmed or linked meanwhile, show the real state
  })
}

export type ExamAction = 'confirm' | 'cancel' | 'reset'

/** The exam id goes with each call: "save and confirm" confirms an exam that did not exist at render time. */
export function useExamAction() {
  const qc = useQueryClient()
  const invalidate = useInvalidateExams()
  return useMutation({
    mutationFn: async (v: { id: string; action: ExamAction }) =>
      (await api.post<Exam>(`/exams/${v.id}/${v.action}`)).data,
    onSuccess: (exam) => {
      qc.setQueryData(examKeys.one(exam.id), exam)
      void invalidate()
    },
    onError: () => invalidate(), // e.g. 409: linked at the till meanwhile, show the real state
  })
}

/** A new customer straight from the exam room (name and phone are enough). */
export function useCreateCustomer() {
  return useMutation({
    mutationFn: async (body: CustomerIn) => (await api.post<Customer>('/customers', body)).data,
  })
}
