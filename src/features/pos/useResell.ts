import { useState } from 'react'

import { api } from '@/api/client'
import { useCancelDraft } from '@/api/pos'
import type { Customer, Order } from '@/api/types'
import { type CartLine, useCart } from '@/features/pos/cartStore'
import { confirmAction } from '@/lib/confirm'
import { fromTiyin, lineTotal, normalizeAmount, sumQtys, toInputDecimal, toMilli, toTiyin } from '@/lib/money'
import { toast } from '@/lib/toast'

export type RefundedLine = { line_id: string; qty: string }

/** The refunded goods as cart lines: one per variant, at the old price and with their share of the old discount. */
function refundedCart(o: Order, refunded: RefundedLine[]): CartLine[] {
  const merged: CartLine[] = []
  const discounts = new Map<string, bigint>()
  for (const rl of refunded) {
    const l = o.lines.find((item) => item.id === rl.line_id)
    if (!l) continue
    const qty = normalizeAmount(toInputDecimal(rl.qty, '1'))
    const orderQtyMilli = toMilli(l.qty)
    const orderGross = lineTotal(l.list_price, l.qty, '0')
    const orderNet = toTiyin(l.subtotal)
    const orderDiscount = orderGross > orderNet ? orderGross - orderNet : 0n
    const scaledDiscount =
      orderQtyMilli > 0n ? (orderDiscount * toMilli(qty) + orderQtyMilli / 2n) / orderQtyMilli : 0n
    discounts.set(l.variant_id, (discounts.get(l.variant_id) ?? 0n) + scaledDiscount)
    const existing = merged.find((x) => x.key === l.variant_id)
    if (existing) {
      existing.qty = sumQtys([existing.qty, qty])
      continue
    }
    merged.push({
      key: l.variant_id,
      variant: {
        id: l.variant_id,
        name: l.variant_name ?? 'Mahsulot',
        combination: '',
        barcode: null,
        price: normalizeAmount(toInputDecimal(l.list_price, '0')),
        uom: null,
      },
      qty,
      discountBy: 'pct',
      discount: '0',
    })
  }
  for (const line of merged) {
    const off = discounts.get(line.key) ?? 0n
    if (off > 0n) {
      line.discountBy = 'amount'
      line.discount = fromTiyin(off).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
    }
  }
  return merged
}

/** A refund whose goods go straight back into the cart, to be changed and sold again. `onLoaded`: show the cart. */
export function useResell(sessionId: string, onLoaded: () => void) {
  const cancelDraft = useCancelDraft(sessionId)
  const [pending, setPending] = useState(false)

  const fill = async (o: Order, refunded: RefundedLine[]) => {
    // the customer comes with the goods: added later, it would make a draft the cashier has just saved stale
    const customer = o.customer_id
      ? await api
          .get<Customer>(`/customers/${o.customer_id}`, { timeout: 5_000 })
          .then((r) => r.data)
          .catch(() => {
            toast.warning("Mijozni yuklab bo'lmadi — qayta tanlang")
            return null
          })
      : null
    setPending(false)
    if (useCart.getState().sessionId !== sessionId) return // the shift was closed meanwhile
    useCart.getState().loadLines(refundedCart(o, refunded), {
      customer,
      sellerId: o.seller_id,
      doctorId: o.doctor_id,
      masterId: o.master_id,
      diagnosis: o.diagnosis_type,
      note: o.note ?? '',
      expectedDate: o.expected_date ?? '',
    })
    onLoaded()
  }

  return {
    pending,
    /** Before the refund: may what is in the cart now be thrown away? */
    mayReplaceCart: async (): Promise<boolean> => {
      const cart = useCart.getState()
      if (cart.lines.length === 0 && cart.draft === null) return true
      return confirmAction({
        title: 'Savatda tugallanmagan sotuv bor',
        message: cart.draft
          ? `Hozirgi savat va ${cart.draft.number} qoralamasi bekor qilinib, o'rniga qaytarilgan tovarlar yuklanadi. Davom etasizmi?`
          : "Hozirgi savat tozalanib, o'rniga qaytarilgan tovarlar yuklanadi. Davom etasizmi?",
        confirmLabel: 'Ha, almashtirish',
        tone: 'danger',
      })
    },
    /** After the refund: the cart's old draft (as it was before the refund) is cancelled, the goods take its place. */
    load: (o: Order, refunded: RefundedLine[], oldDraft: Order | null) => {
      setPending(true)
      const proceed = () => {
        toast.success('Qaytarildi — tovarlar savatga yuklandi')
        void fill(o, refunded)
      }
      if (!oldDraft) {
        proceed()
        return
      }
      cancelDraft.mutate(oldDraft.id, {
        onSuccess: proceed,
        onError: () => {
          toast.warning(`${oldDraft.number} qoralamasini bekor qilib bo'lmadi, to'lanmagan sotuvlar ichidan bekor qiling`)
          proceed()
        },
      })
    },
  }
}
