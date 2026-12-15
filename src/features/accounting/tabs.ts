import type { SectionTab } from '@/features/accounting/common'

/** The section's pages: the in-page tabs and the sidebar both read this list (they always match). */
const R = ['accounting.read']
export const ACCOUNTING_TABS: SectionTab[] = [
  { to: '/accounting', end: true, label: 'Hisoblar rejasi', perms: R },
  { to: '/accounting/entries', label: 'Provodkalar', perms: R },
  { to: '/accounting/manual', label: "Qo'lda provodka", perms: ['accounting.manage'] },
  { to: '/accounting/trial-balance', label: 'Aylanma-saldo', perms: R },
  { to: '/accounting/partners', label: "Hamkorlar qoldig'i", perms: R },
  { to: '/accounting/statement', label: 'Akt sverki', perms: R },
  { to: '/accounting/profit-loss', label: 'Foyda va zarar', perms: R },
  { to: '/accounting/rates', label: 'Valyuta kurslari', perms: R },
  { to: '/accounting/interbranch', label: 'Filiallararo qarzlar', perms: ['accounting.read', 'treasury.read'] },
]
