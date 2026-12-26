import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import type { FromSafe } from '@/api/pos'
import { confirmAction } from '@/lib/confirm'
import { formatMoney } from '@/lib/format'
import { fromTiyin } from '@/lib/money'
import { toast } from '@/lib/toast'

/**
 * Money given back in cash when the drawer holds less than that: the rest is brought from the safe first.
 * `shiftTab`: what the section with the drawer's cash in and out is called on this screen.
 */
export function useSafeCash(canBringIn: boolean, shiftTab: string) {
  /** Cash this attempt already brought from the safe: it stays in the drawer even if the payout then fails. */
  const [broughtIn, setBroughtIn] = useState<bigint | null>(null)
  return {
    reset: () => setBroughtIn(null),
    /** `told`: what the form said will come from the safe. The server knows the real shortage: more than that is asked. */
    fromSafe: (told: bigint): FromSafe | undefined => {
      setBroughtIn(null)
      return canBringIn
        ? {
            agree: async (short) =>
              short <= told + 100n || // the form's sum is an estimate, rounded a little differently
              confirmAction({
                title: 'Kassada naqd yetarli emas',
                message: `Seyfdan ${formatMoney(fromTiyin(short))} kassaga kiritilib, mijozga qaytarilsinmi?`,
                confirmLabel: 'Ha, seyfdan kiritish',
                tone: 'danger',
              }),
            brought: (short) => {
              setBroughtIn(short)
              toast.info(`Seyfdan kassaga ${formatMoney(fromTiyin(short))} kiritildi`)
            },
          }
        : undefined
    },
    /** The payout was refused after the cash had come in: that must stay on the screen. */
    leftover: (error: unknown): string | null =>
      error && broughtIn !== null
        ? `Seyfdan ${formatMoney(fromTiyin(broughtIn))} kassaga kiritildi, lekin qaytarish bajarilmadi: ${errorMessage(error)}. Pul kassada turibdi: qayta urinib ko'ring yoki uni «${shiftTab}» bo'limida «Olish (seyfga)» orqali qaytaring.`
        : null,
  }
}
