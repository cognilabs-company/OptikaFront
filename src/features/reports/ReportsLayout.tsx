import { Suspense } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { PageSpinner } from '@/components/ui'
import { hasAnyPerm } from '@/lib/permissions'

import { REPORT_TABS } from './tabs'

export function ReportsLayout() {
  const me = useMe().data
  const { search } = useLocation()
  const tabs = REPORT_TABS.filter((t) => hasAnyPerm(me, t.perms))
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <h1 className="text-xl font-semibold text-ink">Hisobotlar</h1>
      <nav aria-label="Hisobot turlari" className="flex flex-wrap gap-1 border-b border-line">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            // the period and branch filters travel with the user between reports
            to={{ pathname: t.to, search }}
            end
            className={({ isActive }) =>
              `-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
                isActive ? 'border-coat text-coat-strong' : 'border-transparent text-muted hover:text-ink'
              }`
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Suspense fallback={<PageSpinner />}>
        <Outlet />
      </Suspense>
    </div>
  )
}
