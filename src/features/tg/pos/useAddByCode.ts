import { useMutation } from '@tanstack/react-query'

import { UserError } from '@/api/errors'
import { variantByBarcode } from '@/api/pos'
import type { Register } from '@/api/types'
import { useCart } from '@/features/pos/cartStore'
import { playScanError, playScanOk } from '@/features/pos/posSound'

import { haptic } from '../telegram'

/** A barcode, scanned or typed → one more of that product in the cart. The phone beeps and shakes like a scanner. */
export function useAddByCode(register: Register) {
  const add = useCart((s) => s.add)
  return useMutation({
    mutationFn: async (code: string) => {
      const v = await variantByBarcode(code, register.branch_id)
      // some readers give an American 12-digit code without the zero in front that the catalogue keeps
      const found = v ?? (/^\d{12}$/.test(code) ? await variantByBarcode(`0${code}`, register.branch_id) : null)
      if (!found) throw new UserError(`"${code}" shtrix-kodli mahsulot topilmadi`)
      return found
    },
    onSuccess: (v) => {
      add(v)
      playScanOk()
      haptic('success')
    },
    onError: () => {
      playScanError()
      haptic('error')
    },
  })
}
