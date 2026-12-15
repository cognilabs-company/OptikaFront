import { useIsMutating } from '@tanstack/react-query'

import { checkoutKey } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { CartTable } from '@/features/pos/CartTable'
import { Checkout } from '@/features/pos/Checkout'
import { CustomerPicker } from '@/features/pos/CustomerPicker'
import { PrescriptionPanel } from '@/features/pos/PrescriptionPanel'
import { ProductSearch } from '@/features/pos/ProductSearch'

export function SaleView({ register, session, active }: { register: Register; session: Session; active: boolean }) {
  // while the draft is saved or paid, the cart can't change under it (no paying lines the cashier just edited)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_380px]">
      <fieldset disabled={busy} aria-busy={busy || undefined} className="flex min-w-0 flex-col gap-4">
        <legend className="sr-only">Savat</legend>
        <ProductSearch register={register} active={active && !busy} />
        <CartTable register={register} />
      </fieldset>
      <aside className="flex flex-col gap-4" aria-label="Mijoz va to'lov">
        <fieldset disabled={busy}>
          <legend className="sr-only">Mijoz</legend>
          <CustomerPicker register={register} session={session} />
        </fieldset>
        <fieldset disabled={busy}>
          <legend className="sr-only">Shifokor va retsept</legend>
          <PrescriptionPanel register={register} />
        </fieldset>
        <Checkout register={register} session={session} />
      </aside>
    </div>
  )
}
