import { type InputHTMLAttributes, useId, useRef, useState } from 'react'

import { Popover } from '@/components/Popover'
import { FIELD } from '@/components/ui'

export interface Suggestion {
  value: string
  label: string
  hint?: string
}

/**
 * A free-text input with our own suggestion list (never the browser's <datalist>): typing filters the
 * suggestions, ↑/↓ move, Enter picks, Escape closes. The typed text stays valid even when nothing matches.
 */
export function SuggestInput({
  value,
  onChange,
  suggestions,
  className = '',
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'list'> & {
  value: string
  onChange: (value: string) => void
  suggestions: readonly Suggestion[]
}) {
  const listId = useId()
  const anchor = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const q = value.trim().toLowerCase()
  const shown = suggestions.filter((s) => !q || s.value.toLowerCase().includes(q) || s.label.toLowerCase().includes(q))
  const visible = open && shown.length > 0

  const pick = (s: Suggestion | undefined) => {
    if (s) onChange(s.value)
    setOpen(false)
  }

  return (
    <>
      <input
        ref={anchor}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-activedescendant={visible ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={(e) => {
          if (!panel.current?.contains(e.relatedTarget)) setOpen(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((a) => Math.min(a + 1, shown.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && visible) {
            e.preventDefault()
            pick(shown[active])
          } else if (e.key === 'Escape' && visible) {
            e.preventDefault()
            e.stopPropagation()
            setOpen(false)
          }
        }}
        className={`${FIELD} ${className}`}
        {...rest}
      />
      <Popover anchor={anchor} open={visible} panelRef={panel} minWidth="anchor">
        <ul id={listId} role="listbox" className="py-1">
          {shown.map((s, i) => (
            <li
              key={s.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => e.preventDefault()} // keep focus in the input
              onPointerMove={() => setActive(i)}
              onClick={() => pick(s)}
              className={`mx-1.5 cursor-pointer rounded-sm px-2.5 py-2 text-sm text-ink ${i === active ? 'bg-coat-soft' : ''}`}
            >
              <span className="block truncate font-medium">{s.label}</span>
              {s.hint && <span className="block truncate text-xs text-muted">{s.hint}</span>}
            </li>
          ))}
        </ul>
      </Popover>
    </>
  )
}
