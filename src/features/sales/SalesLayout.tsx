import { SectionLayout } from '@/features/accounting/common'

import { SALES_TABS } from './tabs'

export function SalesLayout() {
  return (
    <SectionLayout
      title="Savdo nuqtasi"
      subtitle="Barcha kassalar: buyurtmalar, smenalar va to'lovlar"
      label="Savdo nuqtasi bo'limlari"
      tabs={SALES_TABS}
    />
  )
}
