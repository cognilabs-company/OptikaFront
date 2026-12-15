import type { Order, PayMethod, Payment } from '@/api/types'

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

/** Token classes for the state badge (colour is never the only signal: the label says it too). */
export function orderStateTone(o: Order): string {
  if (o.order_type === 'return') return 'bg-warn-soft text-warn'
  switch (o.status) {
    case 'preorder_ready':
      return 'bg-ok-soft text-ok'
    case 'preorder_open':
    case 'draft':
      return 'bg-coat-soft text-coat-strong'
    case 'cancelled':
      return 'bg-line-soft text-muted'
    case 'paid':
      return o.delivery_status === 'delivered' ? 'bg-line-soft text-ink' : 'bg-warn-soft text-warn'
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
