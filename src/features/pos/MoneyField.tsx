import type { InputHTMLAttributes } from 'react'

import { AmountField } from '@/components/AmountInput'

/** Decimal input for amounts: live thousands spacing, numeric keyboard, no browser number-spinner rounding. */
export function MoneyField(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
    label: string
    error?: string
    hint?: string
    ref?: React.Ref<HTMLInputElement>
  },
) {
  return <AmountField decimals={2} {...props} />
}
