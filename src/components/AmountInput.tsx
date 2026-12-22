import { useId, useLayoutEffect, useRef } from 'react'
import type { ChangeEvent, InputHTMLAttributes, Ref } from 'react'

import { FIELD, LABEL } from '@/components/ui'
import { caretAfterAmountFormat, formatAmountInput, limitDecimals } from '@/lib/money'

/**
 * Text input for prices and money amounts that groups thousands with spaces while typing ("5 000 000").
 * - Controlled mode: renders formatted text while passing space-free text to `onChange` so dirty checks stay exact.
 * - Uncontrolled mode (React Hook Form `register`): keeps formatted text in the DOM (schemas run `normalizeAmount`).
 * - `decimals`: how many decimals can be typed (2 for money). Leave it out for quantities, which have 3.
 */
export function AmountInput({
  value,
  defaultValue,
  onChange,
  ref,
  autoComplete = 'off',
  decimals,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { decimals?: number; ref?: Ref<HTMLInputElement> }) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const pendingCaret = useRef<number | null>(null)
  const isControlled = value !== undefined

  useLayoutEffect(() => {
    const pos = pendingCaret.current
    const el = inputRef.current
    if (pos !== null && el && document.activeElement === el) {
      el.setSelectionRange(pos, pos)
      pendingCaret.current = null
    }
  })

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const typed = e.target.value
    const raw = decimals === undefined ? typed : limitDecimals(typed, decimals)
    const rawCaret = e.target.selectionStart ?? raw.length
    const formatted = formatAmountInput(raw)
    const nextCaret = caretAfterAmountFormat(raw, rawCaret, formatted)

    if (isControlled) {
      const clean = raw.replace(/[\s\u00a0]/g, '')
      const prevClean = String(value).replace(/[\s\u00a0]/g, '')
      if (clean === prevClean) {
        e.target.value = formatted
        e.target.setSelectionRange(nextCaret, nextCaret)
        return
      }
      pendingCaret.current = nextCaret
      e.target.value = clean
      onChange?.(e)
      return
    }

    if (formatted !== typed) {
      e.target.value = formatted
      e.target.setSelectionRange(nextCaret, nextCaret)
    }
    onChange?.(e)
  }

  return (
    <input
      {...rest}
      ref={(node) => {
        inputRef.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      }}
      type="text"
      inputMode="decimal"
      autoComplete={autoComplete}
      value={isControlled ? formatAmountInput(String(value)) : undefined}
      defaultValue={defaultValue !== undefined ? formatAmountInput(String(defaultValue)) : undefined}
      onChange={handleChange}
    />
  )
}

/** Labelled version of AmountInput matching TextField layout and accessibility. */
export function AmountField({
  label,
  error,
  hint,
  ref,
  id: givenId,
  className = '',
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: string
  error?: string
  hint?: string
  decimals?: number
  ref?: Ref<HTMLInputElement>
}) {
  const ownId = useId()
  const id = givenId ?? ownId // a caller's id must reach the label too
  const errId = `${id}-err`
  const hintId = `${id}-hint`
  const describedBy = [error && errId, hint && hintId].filter(Boolean).join(' ') || undefined
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <AmountInput
        id={id}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${FIELD} tabular-nums ${className}`}
        {...rest}
      />
      {hint && !error && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
