import type { Order, PayMethod, Payment } from '@/api/types'
import type { BadgeTone } from '@/components/ui'

/** What the cashier calls the order's state; a return is its own kind of document. */
export function orderStateLabel(o: Order): string {
  if (o.order_type === 'return') return 'Qaytarish'
  switch (o.status) {
    case 'draft':
      return 'Qoralama'
    case 'preorder_open':
      return 'Oldindan buyurtma: kutilmoqda'
    case 'preorder_ready':
      return 'Oldindan buyurtma: tayyor'
    case 'cancelled':
      return 'Bekor qilingan'
    case 'paid':
      if (o.delivery_status === 'pending') return "To'langan, topshirilmagan"
      if (o.delivery_status === 'partial') return "To'langan, qisman topshirilgan"
      return 'Yakunlangan'
  }
}

/** Badge tone of the state (colour is never the only signal: the label says it too). */
export function orderStateTone(o: Order): BadgeTone {
  if (o.order_type === 'return') return 'warn'
  switch (o.status) {
    case 'preorder_ready':
      return 'ok'
    case 'preorder_open':
      return 'coat'
    case 'draft':
      return 'neutral'
    case 'cancelled':
      return 'muted'
    case 'paid':
      return o.delivery_status === 'delivered' ? 'ok' : 'warn'
  }
}

export const PAYMENT_KIND: Record<Payment['kind'], string> = {
  payment: "To'lov",
  deposit: 'Depozit',
  refund: 'Qaytarildi',
  debt_payment: "Qarz to'lovi",
}

/** Money goes out or comes in mostly as cash: it is the first choice everywhere. */
export function cashFirst(methods: PayMethod[]): PayMethod[] {
  return [...methods].sort((a, b) => Number(a.type !== 'cash') - Number(b.type !== 'cash'))
}

/** A receipt is proof of money taken or given back: a draft has none yet, a cancelled order must not look paid. */
export function hasReceipt(o: Pick<Order, 'status'>): boolean {
  return o.status !== 'draft' && o.status !== 'cancelled'
}
