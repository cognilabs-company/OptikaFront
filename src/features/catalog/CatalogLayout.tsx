import { Outlet } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { LinkTabs } from '@/components/Tabs'
import { IconBook, IconBox, IconCoins, IconLayers, IconTag } from '@/components/icons'
import { PageHeader } from '@/components/ui'
import { hasAnyPerm } from '@/lib/permissions'

const TABS = [
  { to: '/catalog', end: true, label: 'Mahsulotlar', icon: IconBox, perms: ['catalog.read'] },
  { to: '/catalog/categories', end: false, label: 'Kategoriyalar', icon: IconLayers, perms: ['catalog.read'] },
  { to: '/catalog/pricelists', end: false, label: "Narxlar ro'yxati", icon: IconCoins, perms: ['catalog.read'] },
  { to: '/catalog/labels', end: false, label: 'Yorliqlar', icon: IconTag, perms: ['catalog.read'] },
  { to: '/catalog/refs', end: false, label: "Ma'lumotnomalar", icon: IconBook, perms: ['catalog.read'] },
] as const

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
