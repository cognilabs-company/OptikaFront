import { IconInbox, IconInfo, IconLens } from '@/components/icons'
import { CUSTOMER_BOT } from '@/lib/features'

/** The section's pages: the in-page tabs and the sidebar both read this list (they always match). */
export const CRM_TABS = [
  { to: '/crm', end: true, label: 'Linza eslatmalari', icon: IconLens, perms: ['crm.reminder.read'] },
  { to: '/crm/notifications', end: false, label: 'Xabarlar', icon: IconInbox, perms: ['crm.reminder.read'] },
  ...(CUSTOMER_BOT
    ? ([{ to: '/crm/faq', end: false, label: 'Savol-javob (FAQ)', icon: IconInfo, perms: ['crm.faq.manage'] }] as const)
    : []),
] as const
