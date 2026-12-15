import { Outlet } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { LinkTabs } from '@/components/Tabs'
import { IconUsers, IconUser } from '@/components/icons'
import { PageHeader } from '@/components/ui'
import { hasAnyPerm } from '@/lib/permissions'

const TABS = [
  { to: '/customers', label: 'Mijozlar', icon: IconUsers, perms: ['customer.read'] },
  { to: '/doctors', label: 'Shifokorlar', icon: IconUser, perms: ['customer.read', 'exam.read'] },
] as const

export function CustomersLayout() {
  const me = useMe().data
  const tabs = TABS.filter((t) => hasAnyPerm(me, t.perms))
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader title="Mijozlar" subtitle="Mijozlar bazasi va yo'naltiruvchi shifokorlar" />
      <LinkTabs label="Mijozlar bo'limlari" tabs={tabs} />
      <Outlet />
    </div>
  )
}
