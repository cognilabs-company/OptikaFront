import type { PayMethod } from '@/api/types'
import { formatMoney } from '@/lib/format'
import { fromTiyin, toTiyin } from '@/lib/money'

/** What the open shift's drawer holds, and whether this user may bring cash into it from the safe. */
export interface Drawer {
  cash: string | null // null: not loaded, the server decides
  canBringIn: boolean
}

/** How much cash (tiyin) the drawer lacks to pay `sum` back by `method`; 0 for card, Click and so on. */
export function drawerShort(drawer: Drawer, method: PayMethod | undefined, sum: bigint): bigint {
  if (method?.type !== 'cash' || drawer.cash === null) return 0n
  const lack = sum - toTiyin(drawer.cash)
  return sum > 0n && lack > 0n ? lack : 0n
}

export function shortNote(drawer: Drawer, short: bigint): string {
  const has = drawer.cash !== null && toTiyin(drawer.cash) > 0n ? drawer.cash : '0'
  const lack = formatMoney(fromTiyin(short))
  return `Kassada ${formatMoney(has)} naqd bor. ${
    drawer.canBringIn ? `Yetmagan ${lack} seyfdan kiritiladi.` : `Yetmagan ${lack}ni avval menejer seyfdan kiritishi kerak.`
  }`
}
