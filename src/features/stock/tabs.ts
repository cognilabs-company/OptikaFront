/** Ombor tabs and the permissions that open them (mirror the backend `require` of each API). */
export const STOCK_TABS = [
  { to: '/stock', end: true, label: 'Qoldiqlar', perms: ['stock.read'] },
  { to: '/stock/moves', end: false, label: 'Harakatlar', perms: ['stock.read'] },
  { to: '/stock/adjust', end: false, label: 'Kirim / spisanie', perms: ['stock.adjust'] },
  { to: '/stock/counts', end: false, label: 'Inventarizatsiya', perms: ['stock.count'] },
  {
    to: '/stock/transfers',
    end: false,
    label: "O'tkazmalar",
    perms: ['stock.read', 'transfer.manage', 'transfer.receive'],
  },
] as const

/** Any of these opens the Ombor section. */
export const STOCK_PERMS = [...new Set(STOCK_TABS.flatMap((t) => t.perms))]
