import type { InputHTMLAttributes } from 'react'

import { TextField } from '@/components/ui'

/** Decimal input for amounts: numeric keyboard, no browser number-spinner rounding. */
export function MoneyField(
  props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
    label: string
    error?: string
    ref?: React.Ref<HTMLInputElement>
  },
) {
  return <TextField type="text" inputMode="decimal" autoComplete="off" {...props} />
}
