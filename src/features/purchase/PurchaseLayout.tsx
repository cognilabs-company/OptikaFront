import { IconBook, IconReceipt, IconUsers } from '@/components/icons'
import { SectionLayout, type SectionTab } from '@/features/accounting/common'

const TABS: SectionTab[] = [
  { to: '/purchase', end: true, label: 'Buyurtmalar', icon: IconReceipt, perms: ['purchase.read'] },
  { to: '/purchase/suppliers', label: 'Yetkazib beruvchilar', icon: IconUsers, perms: ['purchase.read'] },
  { to: '/purchase/customs', label: 'ГТД (bojxona)', icon: IconBook, perms: ['purchase.read'] },
]

export function PurchaseLayout() {
  return <SectionLayout title="Xarid" label="Xarid bo'limlari" tabs={TABS} />
}
