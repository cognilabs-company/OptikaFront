import { Outlet } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { LinkTabs } from '@/components/Tabs'
import { PageHeader } from '@/components/ui'
import { hasAnyPerm } from '@/lib/permissions'

import { CATALOG_TABS as TABS } from './tabs'


export function CatalogLayout() {
  const me = useMe().data
  const tabs = TABS.filter((t) => hasAnyPerm(me, t.perms))
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader title="Katalog" subtitle="Mahsulotlar, kategoriyalar, narxlar va yorliqlar" />
      <LinkTabs label="Katalog bo'limlari" tabs={tabs} />
      <Outlet />
    </div>
  )
}
