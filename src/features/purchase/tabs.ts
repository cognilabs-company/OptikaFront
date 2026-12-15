import { IconBook, IconReceipt, IconUsers } from '@/components/icons'
import type { SectionTab } from '@/features/accounting/common'

/** The section's pages: the in-page tabs and the sidebar both read this list (they always match). */
export const PURCHASE_TABS: SectionTab[] = [
  { to: '/purchase', end: true, label: 'Buyurtmalar', icon: IconReceipt, perms: ['purchase.read'] },
  { to: '/purchase/suppliers', label: 'Yetkazib beruvchilar', icon: IconUsers, perms: ['purchase.read'] },
  { to: '/purchase/customs', label: 'ГТД (bojxona)', icon: IconBook, perms: ['purchase.read'] },
]
