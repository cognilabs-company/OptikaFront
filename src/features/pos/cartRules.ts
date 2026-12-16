import { useMe } from '@/api/auth'
import type { Register } from '@/api/types'
import type { CartLine } from '@/features/pos/cartStore'
import { lineDiscount } from '@/features/pos/discount'
import { hasPerm } from '@/lib/permissions'

/** Valid qty and discount, and the discount (as an exact %) within the till's limit. */
export function lineIsValid(l: CartLine, maxDiscount: number | null): boolean {
  const d = lineDiscount(l)
  return d !== null && (maxDiscount === null || d.pct <= maxDiscount)
}

/** null = no limit; 0 = discounts not allowed here. */
export function useMaxDiscount(register: Register): number | null {
  const me = useMe().data
  if (!register.allow_manual_discount || !hasPerm(me, 'pos.discount')) return 0
  if (hasPerm(me, 'pos.discount_unlimited')) return null
  return Number(register.max_discount_pct)
}
