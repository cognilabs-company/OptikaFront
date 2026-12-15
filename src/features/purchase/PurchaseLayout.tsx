import { SectionLayout } from '@/features/accounting/common'

import { PURCHASE_TABS as TABS } from './tabs'


export function PurchaseLayout() {
  return <SectionLayout title="Xarid" label="Xarid bo'limlari" tabs={TABS} />
}
