import { IconUser, IconUsers } from '@/components/icons'

/** The section's pages: the in-page tabs and the sidebar both read this list (they always match). */
export const CUSTOMERS_TABS = [
  { to: '/customers', label: 'Mijozlar', icon: IconUsers, perms: ['customer.read'] },
  { to: '/doctors', label: 'Shifokorlar', icon: IconUser, perms: ['customer.read', 'exam.read'] },
] as const
