import { useMe } from '@/api/auth'
import type { Register } from '@/api/types'
import type { CartLine } from '@/features/pos/cartStore'
import { PCT, QTY } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

export function lineIsValid(l: CartLine, maxDiscount: number | null): boolean {
  if (!QTY.test(l.qty) || Number(l.qty) <= 0) return false
  if (!PCT.test(l.discountPct)) return false
  const d = Number(l.discountPct)
  return d >= 0 && d <= 100 && (maxDiscount === null || d <= maxDiscount)
}

/** null = no limit; 0 = discounts not allowed here. */
export function useMaxDiscount(register: Register): number | null {
  const me = useMe().data
  if (!register.allow_manual_discount || !hasPerm(me, 'pos.discount')) return 0
  if (hasPerm(me, 'pos.discount_unlimited')) return null
  return Number(register.max_discount_pct)
}
