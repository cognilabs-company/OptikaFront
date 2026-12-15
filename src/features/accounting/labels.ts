import type { AccountType, EntryStatus } from '@/api/accounting'
import type { BadgeTone } from '@/components/ui'

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  asset: 'Aktiv',
  liability: 'Passiv (majburiyat)',
  equity: 'Kapital',
  income: 'Daromad',
  expense: 'Xarajat',
}

export const ENTRY_STATUS_LABEL: Record<EntryStatus, string> = {
  draft: 'Qoralama',
  posted: "O'tkazilgan",
  cancelled: 'Bekor qilingan',
}
export const ENTRY_STATUS_TONE: Record<EntryStatus, BadgeTone> = { draft: 'neutral', posted: 'ok', cancelled: 'danger' }

export const JOURNAL_TYPE_LABEL: Record<string, string> = {
  sale: 'Sotuv',
  purchase: 'Xarid',
  cash: 'Kassa',
  bank: 'Bank',
  stock: 'Ombor',
  general: 'Umumiy',
}

export const PARTNER_TYPE_LABEL: Record<string, string> = {
  customer: 'Mijoz',
  supplier: 'Yetkazib beruvchi',
  doctor: 'Shifokor',
  employee: 'Xodim',
  branch: 'Filial',
}

interface PartnerAccount {
  code: string
  label: string
  types: string[]
  firstType: string
}
export const DEFAULT_PARTNER_ACCOUNT: PartnerAccount = { code: '4010', label: '4010: mijozlar qarzi', types: ['customer'], firstType: 'customer' }
/** Partner-balances accounts of the spec §6 and the partner kinds each one holds. */
export const PARTNER_ACCOUNTS: PartnerAccount[] = [
  DEFAULT_PARTNER_ACCOUNT,
  { code: '6010', label: '6010: yetkazib beruvchilar', types: ['supplier'], firstType: 'supplier' },
  { code: '6990', label: '6990: komissiya (shifokor, xodim)', types: ['doctor', 'employee'], firstType: 'doctor' },
]
