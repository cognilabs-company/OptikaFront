import type { PaymentRow } from '@/api/types'

export const METHOD_TYPE: Record<PaymentRow['method_type'], string> = {
  cash: 'Naqd',
  card: 'Karta',
  credit: 'Nasiya',
  other: 'Boshqa',
}
