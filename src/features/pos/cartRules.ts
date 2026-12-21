import { useMe } from '@/api/auth'
import type { Register } from '@/api/types'
import type { CartLine } from '@/features/pos/cartStore'
import { lineDiscount } from '@/features/pos/discount'
import { hasPerm } from '@/lib/permissions'

/** Valid qty and parsable discount (between 0 and the line sum). No percentage cap. */
export function lineIsValid(l: CartLine): boolean {
  return lineDiscount(l) !== null
}

/** Whether the cashier may apply manual discounts on this register. */
export function useCanDiscount(register: Register): boolean {
  const me = useMe().data
  return register.allow_manual_discount && hasPerm(me, 'pos.discount')
}
