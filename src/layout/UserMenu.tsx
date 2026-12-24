import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { IconChevronDown, IconKey, IconLogout, IconUserSwitch } from '@/components/icons'
import { Popover } from '@/components/Popover'
import { Spinner } from '@/components/ui'
import { ChangePasswordDialog } from '@/features/auth/ChangePasswordDialog'

function initials(name: string): string {
  const parts = name.replace(/\(.*?\)/g, '').trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}

/** Who is signed in (name, role) and the quiet way out: logout lives in this menu, not as a loud button. */
export function UserMenu({ onLogout, loggingOut }: { onLogout: () => void; loggingOut: boolean }) {
  const me = useMe().data
  const [open, setOpen] = useState(false)
  const [changing, setChanging] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus())
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!trigger.current?.contains(t) && !panel.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  if (!me) return null
  const name = me.user.full_name
  const role = me.user.is_superuser ? 'Administrator' : me.user.roles.map((r) => r.name).join(', ')

  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }
  const onKey = (e: React.KeyboardEvent) => {
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    const i = items.indexOf(document.activeElement as HTMLElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = items.length
      items[(i + (e.key === 'ArrowDown' ? 1 : n - 1)) % n]?.focus()
    } else if (e.key === 'Tab') close()
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Foydalanuvchi menyusi: ${name}`}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2.5 rounded-md py-1 pr-2 pl-1 hover:bg-line-soft"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-coat-soft text-xs font-semibold text-coat-strong">
          {initials(name)}
        </span>
        <span className="hidden min-w-0 text-left leading-tight lg:block">
          <span className="block max-w-48 truncate text-sm font-medium text-ink">{name}</span>
          {role && <span className="block max-w-48 truncate text-xs text-muted">{role}</span>}
        </span>
        <IconChevronDown size={16} className="text-muted" />
      </button>
      <Popover anchor={trigger} open={open} panelRef={panel} minWidth={240} align="end">
        <div id={menuId} role="menu" aria-label="Foydalanuvchi" onKeyDown={onKey} className="py-1">
          <div className="border-b border-line-soft px-3 pt-2 pb-2.5">
            <p className="truncate text-sm font-medium text-ink">{name}</p>
            <p className="truncate text-xs text-muted">
              {me.user.login}
              {role && ` · ${role}`}
            </p>
          </div>
          <Link
            role="menuitem"
            to="/pin"
            onClick={() => setOpen(false)}
            className="mx-1 mt-1 flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm text-ink hover:bg-line-soft focus-visible:bg-line-soft"
          >
            <IconUserSwitch size={16} className="text-muted" />
            Xodimni almashtirish
          </Link>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              close() // the dialog then returns focus to the trigger
              setChanging(true)
            }}
            className="mx-1 flex w-[calc(100%-0.5rem)] items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-sm text-ink hover:bg-line-soft focus-visible:bg-line-soft"
          >
            <IconKey size={16} className="text-muted" />
            Parolni almashtirish
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              close() // the confirm modal then returns focus to the trigger, not to an unmounted item
              onLogout()
            }}
            disabled={loggingOut}
            className="mx-1 mb-1 flex w-[calc(100%-0.5rem)] items-center gap-2.5 rounded-sm px-2.5 py-2 text-left text-sm text-danger hover:bg-danger-soft focus-visible:bg-danger-soft"
          >
            {loggingOut ? <Spinner className="size-4" /> : <IconLogout size={16} />}
            Chiqish
          </button>
        </div>
      </Popover>
      {changing && <ChangePasswordDialog login={me.user.login} onClose={() => setChanging(false)} />}
    </>
  )
}
