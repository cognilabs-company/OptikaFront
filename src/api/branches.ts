import { useQuery } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { Branch, Company, Employee, Page } from '@/api/types'

/** Branches the user may work in (the backend already limits the list to the user's branches). */
export function useBranches(enabled = true) {
  return useQuery({
    queryKey: ['branches', { active: true }],
    queryFn: async () => (await api.get<Branch[]>('/branches', { params: { active: true } })).data,
    enabled,
    staleTime: 10 * 60_000,
  })
}

export function useBranchEmployees(branchId: string | undefined) {
  return useQuery({
    queryKey: ['employees', { branchId, active: true }],
    queryFn: async () =>
      (await api.get<Page<Employee>>('/employees', { params: { branch_id: branchId, active: true, limit: 500 } }))
        .data,
    enabled: Boolean(branchId),
  })
}

/** The company card (name on the sidebar and login). Rarely changes. */
export function useCompany(enabled = true) {
  return useQuery({
    queryKey: ['company'],
    queryFn: async () => (await api.get<Company>('/company')).data,
    enabled,
    staleTime: 60 * 60_000,
  })
}
