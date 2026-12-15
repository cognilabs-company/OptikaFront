import { Outlet } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { LinkTabs } from '@/components/Tabs'
import { IconInbox, IconLens, IconInfo } from '@/components/icons'
import { PageHeader } from '@/components/ui'
import { hasAnyPerm } from '@/lib/permissions'

const TABS = [
  { to: '/crm', end: true, label: 'Linza eslatmalari', icon: IconLens, perms: ['crm.reminder.read'] },
  { to: '/crm/notifications', end: false, label: 'Xabarlar', icon: IconInbox, perms: ['crm.reminder.read'] },
  { to: '/crm/faq', end: false, label: 'Savol-javob (FAQ)', icon: IconInfo, perms: ['crm.faq.manage'] },
] as const

export function CrmLayout() {
  const me = useMe().data
  const tabs = TABS.filter((t) => hasAnyPerm(me, t.perms))
  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader title="Call-center" subtitle="Kontakt linza eslatmalari, xabarlar va bot savol-javoblari" />
      <LinkTabs label="Call-center bo'limlari" tabs={tabs} />
      <Outlet />
    </div>
  )
}
