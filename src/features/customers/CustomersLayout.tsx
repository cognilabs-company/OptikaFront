import { Outlet, useLocation } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { LinkTabs } from '@/components/Tabs'
import { PageHeader } from '@/components/ui'
import { hasAnyPerm } from '@/lib/permissions'

import { CUSTOMERS_TABS as TABS } from './tabs'


export function CustomersLayout() {
  const me = useMe().data
  const { pathname } = useLocation()
  const isDoctors = pathname.startsWith('/doctors')
  const tabs = TABS.filter((t) => hasAnyPerm(me, t.perms))
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        title={isDoctors ? 'Shifokorlar' : 'Mijozlar'}
        subtitle={isDoctors ? "Yo'naltiruvchi tashqi shifokorlar" : "Mijozlar bazasi va yo'naltiruvchi shifokorlar"}
      />
      <LinkTabs label="Mijozlar bo'limlari" tabs={tabs} />
      <Outlet />
    </div>
  )
}
