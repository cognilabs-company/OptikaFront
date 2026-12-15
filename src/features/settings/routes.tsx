import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'
import { SETTINGS_PERMS } from '@/layout/nav'

import { SettingsLayout } from './SettingsLayout'

const lazyPage = <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await load())[name] }))

const CompanyPage = lazyPage(() => import('./CompanyPage'), 'CompanyPage')
const BranchesPage = lazyPage(() => import('./BranchesPage'), 'BranchesPage')
const UsersPage = lazyPage(() => import('./UsersPage'), 'UsersPage')
const RolesPage = lazyPage(() => import('./RolesPage'), 'RolesPage')
const EmployeesPage = lazyPage(() => import('./EmployeesPage'), 'EmployeesPage')
const RegistersPage = lazyPage(() => import('./RegistersPage'), 'RegistersPage')
const MethodsPage = lazyPage(() => import('./MethodsPage'), 'MethodsPage')
const LocationsPage = lazyPage(() => import('./LocationsPage'), 'LocationsPage')
const RegionsPage = lazyPage(() => import('./RegionsPage'), 'RegionsPage')
const GeneralPage = lazyPage(() => import('./GeneralPage'), 'GeneralPage')
const JobsPage = lazyPage(() => import('./JobsPage'), 'JobsPage')
const AuditPage = lazyPage(() => import('./AuditPage'), 'AuditPage')

export const settingsRoutes: RouteObject[] = [
  {
    path: 'settings',
    element: guard(SETTINGS_PERMS, <SettingsLayout />),
    children: [
      { index: true, element: null }, // the layout redirects to the first tab the user may open
      { path: 'company', element: guard(['org.settings.manage'], <CompanyPage />) },
      { path: 'branches', element: guard(['org.branch.manage'], guard(['org.branch.read'], <BranchesPage />)) },
      { path: 'users', element: guard(['org.user.manage'], <UsersPage />) },
      { path: 'roles', element: guard(['org.user.manage'], <RolesPage />) },
      { path: 'employees', element: guard(['org.employee.manage'], guard(['org.branch.read'], <EmployeesPage />)) },
      { path: 'registers', element: guard(['pos.config.manage'], guard(['pos.sell'], <RegistersPage />)) },
      { path: 'methods', element: guard(['pos.config.manage'], guard(['pos.sell'], <MethodsPage />)) },
      { path: 'locations', element: guard(['org.branch.manage'], guard(['stock.read', 'org.branch.read'], <LocationsPage />)) },
      { path: 'regions', element: guard(['org.settings.manage'], guard(['customer.read'], <RegionsPage />)) },
      { path: 'general', element: guard(['org.settings.manage'], <GeneralPage />) },
      { path: 'jobs', element: guard(['org.settings.manage'], <JobsPage />) },
      { path: 'audit', element: guard(['audit.read'], <AuditPage />) },
    ],
  },
]
