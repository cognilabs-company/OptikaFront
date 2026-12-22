import { useId, useState } from 'react'
import type { ChangeEvent, InputHTMLAttributes } from 'react'

import { FIELD, LABEL } from '@/components/ui'
import { PHONE_PREFIX, phoneError, phoneView, typePhone } from '@/lib/phone'

const countDigits = (s: string) => s.replace(/\D/g, '').length

/** Caret position right after the n-th digit. */
function afterDigit(text: string, n: number): number {
  let pos = text.startsWith('+') ? 1 : 0
  for (let seen = 0; pos < text.length && seen < n; pos++) if (/\d/.test(text.charAt(pos))) seen++
  return pos
}

/**
 * The only phone input: "+998" is always there, the rest is grouped while typing ("90 123 45 67").
 * `value` / `onChange` carry the compact number the API stores ("+998901234567", "" when empty). Pasting a number in
 * any usual shape works; typing "+" first switches to another country's code. An unfinished number is reported on
 * blur; forms also check `phoneError` before saving.
 */
export function PhoneField({
  label,
  value,
  onChange,
  error,
  hint,
  className = '',
  onBlur,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'defaultValue' | 'onChange'> & {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
}) {
  const id = useId()
  const errId = `${id}-err`
  const hintId = `${id}-hint`
  const prefixId = `${id}-prefix`
  const [touched, setTouched] = useState(false)
  const view = phoneView(value)
  const shownError = error ?? (touched ? phoneError(value) : undefined)
  const describedBy =
    [view.national && prefixId, shownError ? errId : hint && hintId].filter(Boolean).join(' ') || undefined

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const el = e.target
    let text = el.value
    let before = countDigits(text.slice(0, el.selectionStart ?? text.length))
    // Backspace / Delete on a space of the mask: take the digit next to it, otherwise nothing would happen
    if (view.national && text.length < view.text.length && countDigits(text) === countDigits(view.text)) {
      const digits = text.replace(/\D/g, '')
      const how = (e.nativeEvent as InputEvent).inputType
      if (how === 'deleteContentBackward' && before > 0) {
        text = digits.slice(0, before - 1) + digits.slice(before)
        before--
      } else if (how === 'deleteContentForward') {
        text = digits.slice(0, before) + digits.slice(before + 1)
      }
    }
    const next = typePhone(text, value)
    const shown = phoneView(next)
    if (next === value && countDigits(text) > countDigits(shown.text)) before-- // the extra digit was refused
    const caret = shown.national && text.includes('+') ? shown.text.length : afterDigit(shown.text, before)
    // set here, not after the render: the caret survives even when the value did not change
    el.value = shown.text
    el.setSelectionRange(caret, caret)
    if (next !== value) onChange(next)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        {view.national && (
          <span
            id={prefixId}
            className={`pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm tabular-nums ${rest.disabled ? 'text-muted' : 'text-ink'}`}
          >
            {PHONE_PREFIX}
          </span>
        )}
        <input
          autoComplete="off"
          placeholder={view.national ? '90 123 45 67' : undefined}
          {...rest}
          id={id}
          type="tel"
          inputMode="tel"
          aria-invalid={shownError ? true : undefined}
          aria-describedby={describedBy}
          className={`${FIELD} tabular-nums ${className}`}
          style={view.national ? { paddingLeft: '3.35rem' } : undefined}
          value={view.text}
          onChange={handleChange}
          onBlur={(e) => {
            setTouched(true)
            onBlur?.(e)
          }}
        />
      </div>
      {hint && !shownError && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {shownError && (
        <p id={errId} className="text-xs text-danger">
          {shownError}
        </p>
      )}
    </div>
  )
}
