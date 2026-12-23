/** Sozlamalar (admin) API: company, branches, users, roles, employees, registers, methods, locations, regions, settings, audit, jobs. */
import { type QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { Page, Schemas } from '@/api/types'

export type Company = Schemas['CompanyOut']
export type CompanyIn = Schemas['CompanyIn']
export type Branch = Schemas['BranchOut']
export type BranchIn = Schemas['BranchIn']
export type BranchUpdate = Schemas['BranchUpdate']
export type User = Schemas['UserOut']
export type UserIn = Schemas['UserIn']
export type UserUpdate = Schemas['UserUpdate']
export type Role = Schemas['RoleOut']
export type RoleIn = Schemas['RoleIn']
export type Employee = Schemas['EmployeeOut']
export type EmployeeIn = Schemas['EmployeeIn']
export type EmployeeUpdate = Schemas['EmployeeUpdate']
export type Position = Employee['position']
export type RegisterRow = Schemas['RegisterOut']
export type RegisterIn = Schemas['RegisterIn']
export type Method = Schemas['MethodOut']
export type MethodIn = Schemas['MethodIn']
export type Location = Schemas['LocationOut']
export type LocationIn = Schemas['LocationIn']
export type Region = Schemas['RegionOut']
export type District = Schemas['DistrictOut']
export type DistrictIn = Schemas['DistrictIn']
export type PriceList = Schemas['PriceListOut']
export type Setting = Schemas['SettingOut']
export type SettingIn = Schemas['SettingIn']
export type AuditRow = Schemas['AuditOut']

const KEY = 'settings'
const STALE = 30_000

function useList<T>(key: QueryKey, path: string, params?: Record<string, unknown>, enabled = true, refetchInterval: number | false = false) {
  return useQuery({
    queryKey: [KEY, ...key, params ?? {}],
    queryFn: async ({ signal }) => (await api.get<T>(path, { signal, params })).data,
    enabled,
    staleTime: STALE,
    refetchInterval,
  })
}

/** A write that refreshes the area's lists (and any extra key roots that read the same data elsewhere). */
function useWrite<B, R = unknown>(
  send: (body: B) => Promise<R>,
  extraRoots: readonly string[] = [],
) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: send,
    onSuccess: async () => {
      await Promise.all([KEY, ...extraRoots].map((k) => qc.invalidateQueries({ queryKey: [k] })))
    },
  })
}

// ---- company
export const useCompanyCard = (enabled = true) => useList<Company>(['company'], '/company', undefined, enabled)
export const useSaveCompany = () =>
  useWrite<CompanyIn, Company>(async (b) => (await api.put<Company>('/company', b)).data, ['company'])

// ---- branches (all, including inactive)
export const useAllBranches = (enabled = true) => useList<Branch[]>(['branches'], '/branches', undefined, enabled)
export const useSaveBranch = () =>
  useWrite<{ id?: string; body: BranchIn | BranchUpdate }, Branch>(
    async ({ id, body }) =>
      (id ? await api.patch<Branch>(`/branches/${id}`, body) : await api.post<Branch>('/branches', body)).data,
    ['branches', 'locations', 'treasury'],
  )

// ---- roles & permissions
export const useRoles = (enabled = true) => useList<Role[]>(['roles'], '/roles', undefined, enabled)
export const usePermissions = (enabled = true) =>
  useList<Record<string, string>>(['permissions'], '/permissions', undefined, enabled)
export const useSaveRole = () =>
  useWrite<{ id?: string; body: RoleIn }, Role>(async ({ id, body }) =>
    (id ? await api.put<Role>(`/roles/${id}`, body) : await api.post<Role>('/roles', body)).data,
  )

// ---- users
export const useUsers = (p: { q: string; offset: number; limit?: number }, enabled = true) =>
  useList<Page<User>>(['users'], '/users', { q: p.q || undefined, limit: p.limit ?? 50, offset: p.offset }, enabled)
export const useSaveUser = () =>
  useWrite<{ id?: string; body: UserIn | UserUpdate }, User>(async ({ id, body }) =>
    (id ? await api.patch<User>(`/users/${id}`, body) : await api.post<User>('/users', body)).data,
  )

// ---- employees
export interface EmployeeFilter {
  branchId: string
  position: string
  active: string // '' | 'true' | 'false'
  q: string
  offset: number
}
export const useEmployees = (f: EmployeeFilter, enabled = true, refetchInterval: number | false = false) =>
  useList<Page<Employee>>(
    ['employees'],
    '/employees',
    {
      branch_id: f.branchId || undefined,
      position: f.position || undefined,
      active: f.active === '' ? undefined : f.active === 'true',
      q: f.q || undefined,
      limit: 50,
      offset: f.offset,
    },
    enabled,
    refetchInterval,
  )
export const useSaveEmployee = () =>
  useWrite<{ id?: string; body: EmployeeIn | EmployeeUpdate }, Employee>(
    async ({ id, body }) =>
      (id ? await api.patch<Employee>(`/employees/${id}`, body) : await api.post<Employee>('/employees', body)).data,
    ['employees'],
  )

// ---- registers, payment methods, price lists
export const useRegisterRows = (branchId: string, enabled = true) =>
  useList<RegisterRow[]>(['registers'], '/pos/registers', { branch_id: branchId || undefined }, enabled)
export const useSaveRegister = () =>
  useWrite<{ id?: string; body: Omit<RegisterIn, 'max_discount_pct'> }, RegisterRow>(
    async ({ id, body }) =>
      (id ? await api.put<RegisterRow>(`/pos/registers/${id}`, body) : await api.post<RegisterRow>('/pos/registers', body))
        .data,
    ['registers'],
  )
export const useMethodRows = (enabled = true) => useList<Method[]>(['methods'], '/pos/methods', undefined, enabled)
export const useSaveMethod = () =>
  useWrite<{ id?: string; body: MethodIn }, Method>(
    async ({ id, body }) =>
      (id ? await api.put<Method>(`/pos/methods/${id}`, body) : await api.post<Method>('/pos/methods', body)).data,
    ['registers'],
  )
export const usePriceLists = (enabled = true) => useList<PriceList[]>(['pricelists'], '/catalog/pricelists', undefined, enabled)

// ---- locations
export const useLocationRows = (branchId: string, enabled = true) =>
  useList<Location[]>(['locations'], '/locations', { branch_id: branchId || undefined }, enabled)
export const useCreateLocation = () =>
  useWrite<LocationIn, Location>(async (b) => (await api.post<Location>('/locations', b)).data, ['locations'])

// ---- regions / districts
export const useRegionRows = (enabled = true) => useList<Region[]>(['regions'], '/regions', undefined, enabled)
export const useDistrictRows = (enabled = true) => useList<District[]>(['districts'], '/districts', undefined, enabled)
export const useCreateRegion = () =>
  useWrite<{ name: string }, Region>(async (b) => (await api.post<Region>('/regions', b)).data, ['regions', 'districts'])
export const useSaveDistrict = () =>
  useWrite<{ id?: string; body: DistrictIn }, District>(
    async ({ id, body }) =>
      (id ? await api.put<District>(`/districts/${id}`, body) : await api.post<District>('/districts', body)).data,
    ['regions', 'districts'],
  )

// ---- general settings (key → value)
export const useSettingRows = (enabled = true) => useList<Setting[]>(['values'], '/settings', undefined, enabled)
export const useSaveSetting = () =>
  useWrite<SettingIn, Setting>(async (b) => (await api.put<Setting>('/settings', b)).data)

// ---- audit
export interface AuditFilter {
  entity: string
  entityId: string
  userId: string
  offset: number
}
/** Everyone who can be in the log, for its filter: names only (the full /users list needs its own right). */
export const useAuditUsers = () => useList<Schemas['NameRef'][]>(['audit', 'users'], '/audit/users')
export const useAudit = (f: AuditFilter, enabled = true) =>
  useList<Page<AuditRow>>(
    ['audit'],
    '/audit',
    {
      entity: f.entity || undefined,
      entity_id: f.entityId || undefined,
      user_id: f.userId || undefined,
      limit: 50,
      offset: f.offset,
    },
    enabled,
  )

// ---- manual runs of the scheduled jobs (names are fixed by the backend: crm/router.py JOBS)
export const JOB_NAMES = ['lens_reminders', 'outbox', 'daily_revenue', 'cbu_rates', 'commission'] as const
export type JobName = (typeof JOB_NAMES)[number]
export const useRunJob = () =>
  useMutation({
    mutationFn: async (name: JobName) => (await api.post<Record<string, unknown>>(`/crm/jobs/${name}`)).data,
  })
