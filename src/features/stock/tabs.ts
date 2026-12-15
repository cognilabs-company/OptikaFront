import { IconClipboard, IconLayers, IconMoves, IconPlusMinus, IconTruck } from '@/components/icons'

/** Ombor tabs and the permissions that open them (mirror the backend `require` of each API). */
export const STOCK_TABS = [
  { to: '/stock', end: true, label: 'Qoldiqlar', icon: IconLayers, perms: ['stock.read'] },
  { to: '/stock/moves', end: false, label: 'Harakatlar', icon: IconMoves, perms: ['stock.read'] },
  { to: '/stock/adjust', end: false, label: 'Kirim / spisanie', icon: IconPlusMinus, perms: ['stock.adjust'] },
  { to: '/stock/counts', end: false, label: 'Inventarizatsiya', icon: IconClipboard, perms: ['stock.count'] },
  {
    to: '/stock/transfers',
    end: false,
    label: "O'tkazmalar",
    icon: IconTruck,
    perms: ['stock.read', 'transfer.manage', 'transfer.receive'],
  },
] as const

/** Any of these opens the Ombor section. */
export const STOCK_PERMS = [...new Set(STOCK_TABS.flatMap((t) => t.perms))]
