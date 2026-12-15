import { Suspense } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { LinkTabs } from '@/components/Tabs'
import { PageHeader, PageSpinner } from '@/components/ui'
import { hasAnyPerm } from '@/lib/permissions'

import { SETTINGS_TABS, settingsTabAllowed } from './tabs'

export function SettingsLayout() {
  const me = useMe().data
  const { pathname } = useLocation()
  const tabs = SETTINGS_TABS.filter((t) => settingsTabAllowed((p) => hasAnyPerm(me, p), t))
  if (pathname.replace(/\/$/, '') === '/settings' && tabs[0]) return <Navigate to={tabs[0].to} replace />

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader title="Sozlamalar" subtitle="Kompaniya, filiallar, foydalanuvchilar va tizim sozlamalari" />
      <LinkTabs label="Sozlamalar bo'limlari" tabs={tabs.map((t) => ({ to: t.to, label: t.label }))} />
      <Suspense fallback={<PageSpinner />}>
        <Outlet />
      </Suspense>
    </div>
  )
}
