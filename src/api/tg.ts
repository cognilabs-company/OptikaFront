/**
 * Staff Telegram Mini App (`/tg-staff`). A separate door from the ERP: no cookie session and no token, Telegram's signed
 * `initData` goes with every request. So it has its own axios instance (the ERP's 401 handling never sees it) and
 * its own query client (`features/tg/queryClient`).
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'

import { getInitData } from '@/features/tg/telegram'

import type { Schemas } from './types'

export type TgMe = Schemas['app__modules__staffbot__webapp_router__MeOut']
export type TgJobRow = Schemas['JobItemOut']
export type TgJobPage = Schemas['Page_JobItemOut_']
export type TgJob = Schemas['app__modules__staffbot__webapp_router__JobOut']
export type TgJobMove = Schemas['app__modules__staffbot__webapp_router__MoveOut']
export type TgJobStatus = Schemas['JobStatus']
export type TgMoved = Schemas['JobMovedOut']
export type TgBalance = Schemas['app__modules__staffbot__webapp_router__BalanceOut']
export type TgScope = 'my' | 'ready' | 'free'

const PAGE_SIZE = 50

const http = axios.create({ baseURL: '/api/v1/tg', timeout: 30_000 })
http.interceptors.request.use((config) => {
  config.headers.set('Authorization', `tma ${getInitData()}`)
  return config
})

export const tgKeys = {
  me: ['tg', 'me'] as const,
  lists: ['tg', 'jobs'] as const,
  list: (scope: TgScope) => ['tg', 'jobs', scope] as const,
  job: (id: string) => ['tg', 'job', id] as const,
  balance: ['tg', 'balance'] as const,
}

export function useTgMe(enabled = true) {
  return useQuery({
    queryKey: tgKeys.me,
    queryFn: async ({ signal }) => (await http.get<TgMe>('/me', { signal })).data,
    enabled,
  })
}

export function useTgJobs(scope: TgScope) {
  return useInfiniteQuery({
    queryKey: tgKeys.list(scope),
    queryFn: async ({ pageParam, signal }) =>
      (await http.get<TgJobPage>('/jobs', { params: { scope, limit: PAGE_SIZE, offset: pageParam }, signal })).data,
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = last.offset + last.items.length
      return last.items.length > 0 && next < last.total ? next : undefined
    },
    // a job that moved between two page loads may come twice: keep the first
    select: (data) => [...new Map(data.pages.flatMap((p) => p.items).map((j) => [j.id, j])).values()],
  })
}

export function useTgJob(id: string) {
  return useQuery({
    queryKey: tgKeys.job(id),
    queryFn: async ({ signal }) => (await http.get<TgJob>(`/jobs/${id}`, { signal })).data,
  })
}

export function useTgBalance() {
  return useQuery({
    queryKey: tgKeys.balance,
    queryFn: async ({ signal }) => (await http.get<TgBalance>('/balance', { signal })).data,
  })
}

/** Moves a job. Refused or unanswered: the job and the lists are read again, someone else may have changed it. */
export function useTgMoveJob(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (status: TgJobStatus) => (await http.post<TgMoved>(`/jobs/${id}/status`, { status })).data,
    onSuccess: ({ job }) => qc.setQueryData(tgKeys.job(id), job),
    onError: () => void qc.invalidateQueries({ queryKey: tgKeys.job(id) }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: tgKeys.lists })
      void qc.invalidateQueries({ queryKey: tgKeys.me })
      void qc.invalidateQueries({ queryKey: tgKeys.balance })
    },
  })
}
