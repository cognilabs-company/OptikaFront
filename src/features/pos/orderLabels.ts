import type { Order, PayMethod, Payment } from '@/api/types'
import type { BadgeTone } from '@/components/ui'
import { formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'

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

/** What a payment was. The part put on credit is no money taken, and a refund of it is none given back. */
export function paymentTitle(kind: Payment['kind'], method: PayMethod['type'] | undefined): string {
  if (method !== 'credit') return PAYMENT_KIND[kind]
  return kind === 'refund' ? 'Qarzdan ayirildi' : 'Qarzga yozildi'
}

/** Said after a refund: when a part of it went to the customer's debt, how much is really handed over. */
export function refundNotice(r: Order): string {
  const title = `Qaytarish rasmiylashtirildi: ${r.number}`
  const given = -toTiyin(r.paid_total)
  const toDebt = toTiyin(r.amount_total) - given
  if (toDebt <= 0n) return title
  const money = given > 0n ? `mijozga beriladi: ${formatMoney(given)}` : 'mijozga pul berilmaydi'
  return `${title}. Qarzdan ayirildi: ${formatMoney(toDebt)}, ${money}`
}

/** The sale's own payments, then the ones that paid off its debt later. */
export function allPayments(o: Order): Payment[] {
  return [...o.payments, ...(o.debt_payments ?? [])]
}

/** Money goes out or comes in mostly as cash: it is the first choice everywhere. */
export function cashFirst(methods: PayMethod[]): PayMethod[] {
  return [...methods].sort((a, b) => Number(a.type !== 'cash') - Number(b.type !== 'cash'))
}

/** What is still unpaid of the part sold on credit (due_amount stays what it was at the sale). A server older than
 *  step 56 does not send it yet: then the sum written at the sale is shown, as before. */
export function debtLeft(o: Pick<Order, 'due_amount'> & { debt_left?: string }): string {
  return o.debt_left ?? o.due_amount
}

/** A receipt is proof of money taken or given back: a draft has none yet, a cancelled order must not look paid. */
export function hasReceipt(o: Pick<Order, 'status'>): boolean {
  return o.status !== 'draft' && o.status !== 'cancelled'
}
