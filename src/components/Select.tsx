import { type ReactNode, useEffect, useId, useRef, useState } from 'react'

import { IconCheck, IconChevronDown } from '@/components/icons'
import { Popover } from '@/components/Popover'
import { FIELD, LABEL } from '@/components/ui'

export interface SelectOption {
  value: string
  label: string
  hint?: string
  disabled?: boolean
}

/**
 * Our own select (the browser's one looks different on every OS and can't be styled).
 * Keyboard like a native select: Enter/Space/↓ opens, ↑/↓/Home/End move, Enter picks, Escape closes,
 * typing a letter jumps to the next option starting with it. The label stays a real <label> (getByLabel works).
 */
export function Select({
  label,
  value,
  onChange,
  options,
  id,
  hideLabel = false,
  placeholder = 'Tanlang',
  disabled = false,
  error,
  hint,
  icon,
  className = '',
  size = 'md',
  valueLabel,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly SelectOption[]
  id?: string
  hideLabel?: boolean
  placeholder?: string
  disabled?: boolean
  error?: string
  hint?: string
  icon?: ReactNode
  className?: string
  size?: 'sm' | 'md'
  /** shorter text for the closed trigger (e.g. a branch code in a narrow rail; then no chevron); the list keeps full labels */
  valueLabel?: string
}) {
  const autoId = useId()
  const triggerId = id ?? `${autoId}-trigger`
  const labelId = `${autoId}-label`
  const listId = `${autoId}-list`
  const errId = `${autoId}-err`
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const selectedIndex = options.findIndex((o) => o.value === value)
  const selected = options[selectedIndex]

  const enabledFrom = (start: number, dir: 1 | -1) => {
    for (let i = start; i >= 0 && i < options.length; i += dir) if (!options[i]?.disabled) return i
    return -1
  }

  const openList = () => {
    if (disabled) return
    setActive(selectedIndex >= 0 ? selectedIndex : Math.max(0, enabledFrom(0, 1)))
    setOpen(true)
  }
  const close = (refocus = true) => {
    setOpen(false)
    if (refocus) trigger.current?.focus()
  }
  const pick = (i: number) => {
    const o = options[i]
    if (!o || o.disabled) return
    if (o.value !== value) onChange(o.value)
    close()
  }

  // focus goes into the list when it opens; a click anywhere else closes it
  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => list.current?.focus()) // the popover mounts a frame later
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!trigger.current?.contains(t) && !panel.current?.contains(t)) close(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const typeahead = (key: string, from: number) => {
    const k = key.toLowerCase()
    for (let n = 1; n <= options.length; n++) {
      const i = (from + n) % options.length
      const o = options[i]
      if (o && !o.disabled && o.label.toLowerCase().startsWith(k)) return i
    }
    return -1
  }

  const onTriggerKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      openList()
    } else if (e.key.length === 1 && /\S/.test(e.key)) {
      const i = typeahead(e.key, selectedIndex)
      if (i >= 0 && options[i]) onChange(options[i].value)
    }
  }

  const onListKey = (e: React.KeyboardEvent) => {
    const move = (i: number) => {
      if (i >= 0) setActive(i)
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        move(enabledFrom(active + 1, 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        move(enabledFrom(active - 1, -1))
        break
      case 'Home':
        e.preventDefault()
        move(enabledFrom(0, 1))
        break
      case 'End':
        e.preventDefault()
        move(enabledFrom(options.length - 1, -1))
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        pick(active)
        break
      case 'Escape':
        e.preventDefault()
        e.stopPropagation()
        close()
        break
      case 'Tab':
        close() // focus back on the trigger first: Tab then moves on from the field, not from the portal
        break
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) move(typeahead(e.key, active))
    }
  }

  const height = size === 'sm' ? 'h-8 text-xs' : ''
  const sized = size === 'sm' ? FIELD.replace('h-10', '') : FIELD
  const fieldClass = valueLabel ? sized.replace('px-3', 'px-1') : sized // a short code needs the whole narrow width

  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label id={labelId} htmlFor={triggerId} className={hideLabel ? 'sr-only' : LABEL}>
        {label}
      </label>
      <button
        ref={trigger}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-labelledby={labelId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errId : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKey}
        className={`${fieldClass} ${height} flex items-center gap-2 disabled:cursor-not-allowed ${valueLabel ? 'justify-center text-center text-xs font-semibold' : 'text-left'} ${open ? 'border-coat' : ''}`}
      >
        {icon && <span className="text-muted">{icon}</span>}
        <span className={`min-w-0 truncate ${valueLabel ? '' : 'flex-1'} ${selected ? '' : 'text-muted'}`}>
          {selected ? (valueLabel ?? selected.label) : placeholder}
        </span>
        {!valueLabel && <IconChevronDown size={16} className={`text-muted transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && (
        <p id={errId} className="text-xs text-danger">
          {error}
        </p>
      )}
      <Popover anchor={trigger} open={open} panelRef={panel} minWidth={valueLabel ? 240 : 'anchor'}>
        <ul
          ref={list}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={labelId}
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onListKey}
          className="py-1 outline-none"
        >
          {options.map((o, i) => {
            const isSel = o.value === value
            return (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={isSel}
                aria-disabled={o.disabled || undefined}
                onPointerMove={() => !o.disabled && setActive(i)}
                onClick={() => pick(i)}
                className={`mx-1.5 flex cursor-pointer items-center gap-2 rounded-sm px-2.5 py-2 text-sm ${
                  o.disabled ? 'cursor-not-allowed text-muted' : 'text-ink'
                } ${i === active && !o.disabled ? 'bg-coat-soft' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${isSel ? 'font-medium text-coat-strong' : ''}`}>{o.label}</span>
                  {o.hint && <span className="block truncate text-xs text-muted">{o.hint}</span>}
                </span>
                {isSel && <IconCheck size={16} className="text-coat" />}
              </li>
            )
          })}
          {options.length === 0 && <li className="px-3 py-2 text-sm text-muted">Variant yo'q</li>}
        </ul>
      </Popover>
    </div>
  )
}
