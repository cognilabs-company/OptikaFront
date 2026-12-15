import { SectionLayout } from '@/features/accounting/common'

import { TREASURY_TABS as TABS } from './tabs'


export function TreasuryLayout() {
  return <SectionLayout title="G'aznachilik" label="G'aznachilik bo'limlari" tabs={TABS} />
}
