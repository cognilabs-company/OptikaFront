import { IconBook, IconBox, IconCoins, IconLayers, IconTag, IconWrench } from '@/components/icons'

/** The section's pages: the in-page tabs and the sidebar both read this list (they always match). */
export const CATALOG_TABS = [
  { to: '/catalog', end: true, label: 'Mahsulotlar', icon: IconBox, perms: ['catalog.read'] },
  { to: '/catalog/categories', end: false, label: 'Kategoriyalar', icon: IconLayers, perms: ['catalog.read'] },
  { to: '/catalog/lab', end: false, label: 'Laboratoriya', icon: IconWrench, perms: ['catalog.read'] },
  { to: '/catalog/pricelists', end: false, label: "Narxlar ro'yxati", icon: IconCoins, perms: ['catalog.read'] },
  { to: '/catalog/labels', end: false, label: 'Yorliqlar', icon: IconTag, perms: ['catalog.read'] },
  { to: '/catalog/refs', end: false, label: "Ma'lumotnomalar", icon: IconBook, perms: ['catalog.read'] },
] as const
