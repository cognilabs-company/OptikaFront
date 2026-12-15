import { SectionLayout } from '@/features/accounting/common'

import { ACCOUNTING_TABS as TABS } from './tabs'


export function AccountingLayout() {
  return <SectionLayout title="Buxgalteriya" label="Buxgalteriya bo'limlari" tabs={TABS} />
}
