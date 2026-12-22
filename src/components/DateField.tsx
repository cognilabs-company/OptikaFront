import { useEffect, useId, useRef, useState } from 'react'

import { IconCalendar, IconChevronLeft, IconChevronRight } from '@/components/icons'
import { Popover } from '@/components/Popover'
import { FIELD, LABEL } from '@/components/ui'
import { formatDate } from '@/lib/format'
import { isIsoDate, todayIso } from '@/lib/dates'

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const WEEKDAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya']

/** "14.12.2026" or "2026-12-14" (typed or pasted) -> ISO; anything else -> null. */
function parseTyped(text: string): string | null {
  const t = text.trim()
  if (isIsoDate(t)) return t
  const m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(t)
  if (!m) return null
  const iso = `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`
  return isIsoDate(iso) ? iso : null
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
function addMonths(iso: string, n: number): string {
  const d = new Date(`${iso.slice(0, 7)}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  const day = Math.min(Number(iso.slice(8, 10)), last)
  return `${d.toISOString().slice(0, 8)}${String(day).padStart(2, '0')}`
}

/**
 * Our own date field: shows "12 Iyun 2026" (the browser's one follows the OS locale: 12/14/2026 on one PC,
 * 14.12.2026 on another); while focused it switches to "12.06.2026" for quick typing. Type the date, or pick it from the calendar (keyboard: arrows, PageUp/PageDown, Enter).
 * The value stays ISO "YYYY-MM-DD" ('' = empty), exactly what the API takes.
 */
export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  error,
  hideLabel = false,
  ariaLabel,
  className = '',
  size = 'md',
}: {
  label: string
  value: string
  onChange: (iso: string) => void
  min?: string
  max?: string
  error?: string
  hideLabel?: boolean
  ariaLabel?: string
  className?: string
  size?: 'sm' | 'md'
}) {
  const id = useId()
  const errId = `${id}-err`
  const gridId = `${id}-grid`
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<string | null>(null) // text being typed; null = show the value
  const [open, setOpen] = useState(false)
  const [focusDay, setFocusDay] = useState(value || todayIso())
  const [typedBad, setTypedBad] = useState(false)

  const shown = draft ?? (isIsoDate(value) ? formatDate(value) : value)
  const outOfRange = (iso: string) => Boolean((min && iso < min) || (max && iso > max))

  const commit = (text: string) => {
    if (text.trim() === '') {
      setTypedBad(false)
      if (value !== '') onChange('')
      return
    }
    const iso = parseTyped(text)
    setTypedBad(iso === null)
    if (iso && iso !== value) onChange(iso)
  }

  const openCalendar = () => {
    setFocusDay(isIsoDate(value) ? value : todayIso())
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) input.current?.focus()
  }
  const choose = (iso: string) => {
    if (outOfRange(iso)) return
    setDraft(null)
    setTypedBad(false)
    if (iso !== value) onChange(iso)
    close()
  }

  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => grid.current?.focus()) // the popover mounts a frame later
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!box.current?.contains(t) && !panel.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  const onGridKey = (e: React.KeyboardEvent) => {
    const step: Record<string, () => string> = {
      ArrowLeft: () => addDays(focusDay, -1),
      ArrowRight: () => addDays(focusDay, 1),
      ArrowUp: () => addDays(focusDay, -7),
      ArrowDown: () => addDays(focusDay, 7),
      PageUp: () => addMonths(focusDay, -1),
      PageDown: () => addMonths(focusDay, 1),
    }
    const f = step[e.key]
    if (f) {
      e.preventDefault()
      setFocusDay(f())
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(focusDay)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab') {
      close() // continue the tab order from the field, not from the portal at the end of <body>
    }
  }

  // the 6×7 grid of the month that holds focusDay, Monday first
  const first = `${focusDay.slice(0, 7)}-01`
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7
  const start = addDays(first, -lead)
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const today = todayIso()
  const monthIdx = Number(focusDay.slice(5, 7)) - 1
  const invalid = error ?? (typedBad ? 'Sana kun.oy.yil ko\'rinishida bo\'lsin' : undefined)
  const pad = size === 'sm' ? 'h-8 text-xs' : ''

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : LABEL}>
        {label}
      </label>
      <div ref={box} className="relative">
        <input
          ref={input}
          id={id}
          aria-label={ariaLabel}
          inputMode="numeric"
          autoComplete="off"
          placeholder="kk.oo.yyyy"
          value={shown}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? errId : undefined}
          onChange={(e) => {
            setDraft(e.target.value)
            // a complete date (typed or pasted, also ISO from autofill/tests) applies at once
            const iso = parseTyped(e.target.value)
            if (iso) {
              setTypedBad(false)
              if (iso !== value) onChange(iso)
            }
          }}
          onFocus={() => {
            // while editing, the numbers: "12.06.2026" is quicker to correct than "12 Iyun 2026"
            if (draft === null && isIsoDate(value)) setDraft(`${value.slice(8, 10)}.${value.slice(5, 7)}.${value.slice(0, 4)}`)
          }}
          onBlur={(e) => {
            commit(e.target.value)
            setDraft(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && e.altKey) {
              e.preventDefault()
              openCalendar()
            } else if (e.key === 'Enter') {
              commit(e.currentTarget.value)
              setDraft(null)
            }
          }}
          className={`${size === 'sm' ? FIELD.replace('h-10', '') : FIELD} ${pad} min-w-[10.5rem] pr-10 tabular-nums`}
        />
        <button
          type="button"
          aria-label="Kalendarni ochish"
          aria-expanded={open}
          aria-controls={open ? gridId : undefined}
          onClick={() => (open ? close() : openCalendar())}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-muted hover:text-coat"
        >
          <IconCalendar size={17} />
        </button>
      </div>
      {invalid && (
        <p id={errId} className="text-xs text-danger">
          {invalid}
        </p>
      )}
      <Popover anchor={box} open={open} panelRef={panel} minWidth={288} className="p-3">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            aria-label="Oldingi oy"
            onClick={() => setFocusDay(addMonths(focusDay, -1))}
            className="flex size-8 items-center justify-center rounded-md text-ink hover:bg-line-soft"
          >
            <IconChevronLeft size={16} />
          </button>
          <p className="text-sm font-semibold text-ink" aria-live="polite">
            {MONTHS[monthIdx]} {focusDay.slice(0, 4)}
          </p>
          <button
            type="button"
            aria-label="Keyingi oy"
            onClick={() => setFocusDay(addMonths(focusDay, 1))}
            className="flex size-8 items-center justify-center rounded-md text-ink hover:bg-line-soft"
          >
            <IconChevronRight size={16} />
          </button>
        </div>
        <div
          ref={grid}
          id={gridId}
          role="grid"
          tabIndex={0}
          aria-label={`${label}: ${MONTHS[monthIdx]} ${focusDay.slice(0, 4)}`}
          aria-activedescendant={`${gridId}-${focusDay}`}
          onKeyDown={onGridKey}
          className="grid grid-cols-7 gap-0.5 rounded-md outline-offset-2"
        >
          {WEEKDAYS.map((w) => (
            <div key={w} role="columnheader" className="pb-1 text-center text-xs font-medium text-muted">
              {w}
            </div>
          ))}
          {days.map((d) => {
            const inMonth = d.slice(0, 7) === focusDay.slice(0, 7)
            const sel = d === value
            const isFocus = d === focusDay
            const disabled = outOfRange(d)
            return (
              <div
                key={d}
                id={`${gridId}-${d}`}
                role="gridcell"
                aria-selected={sel}
                aria-disabled={disabled || undefined}
                aria-label={formatDate(d)}
                onClick={() => choose(d)}
                className={`flex h-9 items-center justify-center rounded-sm text-sm tabular-nums ${
                  sel
                    ? 'bg-coat font-semibold text-on-coat'
                    : disabled
                      ? 'text-line'
                      : inMonth
                        ? 'text-ink hover:bg-coat-soft'
                        : 'text-muted hover:bg-line-soft'
                } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'} ${isFocus && !sel ? 'ring-2 ring-coat ring-inset' : ''} ${d === today && !sel ? 'font-semibold text-coat' : ''}`}
              >
                {Number(d.slice(8, 10))}
              </div>
            )
          })}
        </div>
        <div className="mt-2 flex justify-between border-t border-line-soft pt-2">
          <button
            type="button"
            onClick={() => choose(today)}
            disabled={outOfRange(today)}
            className="rounded-md px-2 py-1 text-xs font-medium text-coat hover:bg-coat-soft disabled:opacity-50"
          >
            Bugun
          </button>
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('')
                close()
              }}
              className="rounded-md px-2 py-1 text-xs font-medium text-muted hover:bg-line-soft"
            >
              Tozalash
            </button>
          )}
        </div>
      </Popover>
    </div>
  )
}
