import { useIsMutating } from '@tanstack/react-query'

import { checkoutKey } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { CartTable } from '@/features/pos/CartTable'
import { Checkout } from '@/features/pos/Checkout'
import { CustomerPicker } from '@/features/pos/CustomerPicker'
import { PrescriptionPanel } from '@/features/pos/PrescriptionPanel'
import { ProductSearch } from '@/features/pos/ProductSearch'

/**
 * Left: scan/search + the cart (it grows to the screen's height) + the prescription.
 * Right (sticky on desktop): customer and the summary with the total right above the pay button.
 */
export function SaleView({ register, session, active }: { register: Register; session: Session; active: boolean }) {
  // while the draft is saved or paid, the cart can't change under it (no paying lines the cashier just edited)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  return (
    <div className="grid gap-4 lg:min-h-[calc(100dvh-13rem)] lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
      <div className="flex min-w-0 flex-col gap-4">
        <fieldset disabled={busy} aria-busy={busy || undefined} className="flex min-w-0 flex-1 flex-col gap-4">
          <legend className="sr-only">Savat</legend>
          <ProductSearch register={register} active={active && !busy} />
          <CartTable register={register} />
        </fieldset>
        <fieldset disabled={busy} className="min-w-0">
          <legend className="sr-only">Shifokor va retsept</legend>
          <PrescriptionPanel register={register} />
        </fieldset>
      </div>
      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-4 lg:self-start" aria-label="Mijoz va to'lov">
        <fieldset disabled={busy} className="min-w-0">
          <legend className="sr-only">Mijoz</legend>
          <CustomerPicker register={register} session={session} />
        </fieldset>
        <Checkout register={register} session={session} />
      </aside>
    </div>
  )
}
