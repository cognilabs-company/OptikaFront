import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { Alert, PageSpinner } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { hasAnyPerm } from '@/lib/permissions'

import { STOCK_TABS } from './tabs'


export function StockLayout() {
  const me = useMe().data
  const { branch, isLoading } = useCurrentBranch()
  const tabs = STOCK_TABS.filter((t) => hasAnyPerm(me, t.perms))

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-xl font-semibold text-ink">Ombor</h1>
        {branch && <span className="text-sm text-muted">Filial: {branch.name}</span>}
      </div>
      <nav aria-label="Ombor bo'limlari" className="flex flex-wrap gap-1 border-b border-line">
        {tabs.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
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
      {isLoading ? (
        <PageSpinner />
      ) : branch ? (
        <Suspense fallback={<PageSpinner />}>
          <Outlet />
        </Suspense>
      ) : (
        <Alert>Filiallar ro'yxati yuklanmadi yoki sizga filial biriktirilmagan</Alert>
      )}
    </div>
  )
}
