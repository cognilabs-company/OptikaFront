import type { ComponentProps } from 'react'

import type { Order } from '@/api/types'
import { IconPrinter } from '@/components/icons'
import { Button } from '@/components/ui'
import type { useReceiptPrinter } from '@/lib/receiptPrinter'

/**
 * The one "print the receipt" button, the same words, icon and behaviour everywhere (thermal printer first, a browser
 * tab without it). Show `BlockedReceiptLink` next to it for a blocked tab.
 */
export function ReceiptButton({
  order,
  printer,
  children,
  ...button
}: {
  order: Pick<Order, 'id' | 'order_type'>
  printer: ReturnType<typeof useReceiptPrinter>
} & Pick<ComponentProps<typeof Button>, 'variant' | 'size' | 'className' | 'children'>) {
  const printing = printer.pendingId === order.id
  return (
    <Button
      variant="secondary"
      {...button}
      icon={<IconPrinter size={button.size === 'sm' ? 14 : 16} />}
      loading={printing}
      disabled={printer.pendingId !== null}
      onClick={() => void printer.print(order.id)}
    >
      {printing
        ? 'Chop etilmoqda…'
        : order.order_type === 'return'
          ? 'Qaytarish chekini chop etish'
          : 'Chekni chop etish'}
      {children}
    </Button>
  )
}
