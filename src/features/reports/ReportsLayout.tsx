import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { LinkTabs } from '@/components/Tabs'
import { PageHeader, PageSpinner } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { hasAnyPerm } from '@/lib/permissions'

import { REPORT_TABS } from './tabs'

export function ReportsLayout() {
  const me = useMe().data
  const { branch } = useCurrentBranch()
  const { search } = useLocation()
  const tabs = REPORT_TABS.filter((t) => hasAnyPerm(me, t.perms))
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader title="Hisobotlar" subtitle={branch ? `Filial: ${branch.name}` : undefined} />
      <LinkTabs
        label="Hisobot turlari"
        // the period and branch filters travel with the user between reports
        tabs={tabs.map((t) => ({ to: { pathname: t.to, search }, label: t.label, end: true, icon: t.icon }))}
      />
      <Suspense fallback={<PageSpinner />}>
        <Outlet />
      </Suspense>
    </div>
  )
}
