import type { ReactNode } from 'react'

import { AmountInput } from '@/components/AmountInput'
import { IconClose } from '@/components/icons'
import { FIELD } from '@/components/ui'

/** A picked payment method with its sum: in one row, taken away by one tap (a sale, a debt payment). */
export function MethodAmountRow({
  id,
  name,
  value,
  invalid,
  disabled = false,
  onChange,
  onRest,
  onRemove,
  children,
}: {
  /** of the sum's field */
  id: string
  name: string
  value: string
  invalid: boolean
  disabled?: boolean
  onChange: (value: string) => void
  /** Puts what is left into this method; absent = nothing is left */
  onRest?: () => void
  onRemove: () => void
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-coat-tint bg-surface px-2.5 py-2 shadow-card">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="min-w-0 max-w-28 shrink-0 truncate text-sm font-semibold text-ink">
          {name}
        </label>
        <AmountInput
          decimals={2}
          id={id}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid || undefined}
          onFocus={(e) => e.target.select()}
          className={`${FIELD} h-10 min-w-0 flex-1 text-right text-base font-semibold tabular-nums`}
        />
        {onRest && (
          <button
            type="button"
            disabled={disabled}
            onClick={onRest}
            className="shrink-0 rounded-sm bg-coat-soft px-2 py-1 text-xs font-medium text-coat-strong hover:bg-coat-tint"
          >
            Qolgani
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          aria-label={`${name}: olib tashlash`}
          onClick={onRemove}
          className="flex size-8 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-danger-soft hover:text-danger"
        >
          <IconClose size={15} />
        </button>
      </div>
      {children}
    </div>
  )
}
