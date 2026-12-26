import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { LinkTabs } from '@/components/Tabs'
import { Alert, PageHeader, PageSpinner } from '@/components/ui'
import { useBranchSubtitle, useCurrentBranch } from '@/lib/currentBranch'
import { hasAnyPerm } from '@/lib/permissions'

import { STOCK_TABS } from './tabs'

export function StockLayout() {
  const me = useMe().data
  const { branch, isLoading } = useCurrentBranch()
  const subtitle = useBranchSubtitle()
  const tabs = STOCK_TABS.filter((t) => hasAnyPerm(me, t.perms))

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader title="Ombor" subtitle={subtitle} />
      <LinkTabs label="Ombor bo'limlari" tabs={tabs} />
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
