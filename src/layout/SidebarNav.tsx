import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, matchPath, useLocation } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { IconChevronDown } from '@/components/icons'
import { useHiddenPage } from '@/lib/viewMode'
import { type NavChild, type NavGroup, type NavItem, navChildVisible } from '@/layout/nav'
import { useUi } from '@/stores/ui'

/** Is this child page the current one? (same rule as NavLink: `end` = exact path, else the path and below) */
function childActive(pathname: string, c: NavChild): boolean {
  return Boolean(matchPath({ path: c.to, end: c.end ?? false }, pathname))
}

/** The section the user is in: its own path or any of its sub-pages. */
function sectionActive(pathname: string, n: NavItem, kids: readonly NavChild[]): boolean {
  if (n.to === '/') return pathname === '/'
  return Boolean(matchPath({ path: n.to, end: false }, pathname)) || kids.some((c) => childActive(pathname, c))
}

const media = (q: string) => ({
  subscribe: (cb: () => void) => {
    const m = window.matchMedia(q)
    m.addEventListener('change', cb)
    return () => m.removeEventListener('change', cb)
  },
  get: () => window.matchMedia(q).matches,
})
const md = media('(min-width: 768px)')
const lg = media('(min-width: 1024px)')

/** Icon rail = tablets (768–1023 px) always, desktops when the user collapsed the menu; the phone drawer never. */
function useRail(collapsed: boolean): boolean {
  const isMd = useSyncExternalStore(md.subscribe, md.get, () => false)
  const isLg = useSyncExternalStore(lg.subscribe, lg.get, () => true)
  return isMd && (collapsed || !isLg)
}

/**
 * The menu: groups of sections; a section with sub-pages expands (smooth height, rotating chevron) and lists them
 * with a thin guide line. The current section opens by itself; open/closed choices are remembered. On the narrow
 * rail the sub-pages appear in a flyout next to the icon.
 */
export function SidebarNav({
  groups,
  footer,
  onNavigate,
  firstLinkRef,
}: {
  groups: readonly NavGroup[]
  footer: readonly NavItem[]
  onNavigate: () => void
  firstLinkRef?: React.Ref<HTMLAnchorElement>
}) {
  const collapsed = useUi((s) => s.navCollapsed)
  const rail = useRail(collapsed)
  const first = groups[0]?.items[0]
  const ref = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const me = useMe().data
  const hidden = useHiddenPage()
  const all = [...groups.flatMap((g) => g.items), ...footer]
  const activeKey = all.find((n) => sectionActive(pathname, n, (n.children ?? []).filter((c) => navChildVisible(me, c) && !hidden(c.to))))?.to
  const resetNavOpen = useUi((s) => s.resetNavOpen)
  const lastKey = useRef(activeKey)
  // moving into another section: it opens by itself and the others fold (manual choices are kept on reload)
  useEffect(() => {
    if (lastKey.current !== activeKey) resetNavOpen()
    lastKey.current = activeKey
  }, [activeKey, resetNavOpen])
  // the current page stays in sight in a long menu (after the unfold animation)
  useEffect(() => {
    const t = window.setTimeout(() => ref.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }), 320)
    return () => window.clearTimeout(t)
  }, [pathname])
  return (
    <nav ref={ref} aria-label="Asosiy menyu" className="flex min-h-full flex-col px-3 py-3">
      {groups.map((g, gi) => (
        <div key={g.title ?? 'top'} className={gi > 0 ? 'mt-3' : ''}>
          {g.title &&
            (rail ? (
              <hr className="mx-2 mb-2 border-line-soft" />
            ) : (
              <p className="mb-1 px-3 text-[11px] font-semibold tracking-wider text-muted uppercase">{g.title}</p>
            ))}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((n) => (
              <li key={n.to}>
                <Section item={n} rail={rail} activeKey={activeKey} onNavigate={onNavigate} linkRef={n === first ? firstLinkRef : undefined} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {footer.length > 0 && (
        <ul className="mt-auto flex flex-col gap-0.5 border-t border-line-soft pt-3">
          {footer.map((n) => (
            <li key={n.to}>
              <Section item={n} rail={rail} activeKey={activeKey} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      )}
    </nav>
  )
}

const ROW =
  'group relative flex h-9 w-full items-center gap-3 rounded-md px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat'

function Section({
  item: n,
  rail,
  activeKey,
  onNavigate,
  linkRef,
}: {
  item: NavItem
  rail: boolean
  activeKey: string | undefined
  onNavigate: () => void
  linkRef?: React.Ref<HTMLAnchorElement>
}) {
  const me = useMe().data
  const { pathname } = useLocation()
  const hidden = useHiddenPage()
  const kids = (n.children ?? []).filter((c) => navChildVisible(me, c) && !hidden(c.to))
  const active = sectionActive(pathname, n, kids)
  const stored = useUi((s) => s.navOpen[n.to])
  const setOpen = useUi((s) => s.setNavOpen)
  const open = stored ?? active // the current section opens by itself unless the user closed it
  const listId = useId()

  const accent = active ? 'bg-coat-soft font-medium text-coat-strong' : 'text-ink hover:bg-line-soft'
  const bar = active && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r bg-coat" aria-hidden="true" />
  const icon = <n.icon size={19} className={active ? 'text-coat' : 'text-muted group-hover:text-ink'} />

  if (rail) {
    if (kids.length === 0)
      return (
        <NavLink ref={linkRef} to={n.to} end={n.to === '/'} onClick={onNavigate} title={n.label} className={`${ROW} justify-center px-0 ${accent}`}>
          {bar}
          {icon}
          <span className="sr-only">{n.label}</span>
        </NavLink>
      )
    return <RailFlyout item={n} kids={kids} active={active} accent={accent} bar={bar} icon={icon} onNavigate={onNavigate} />
  }

  if (kids.length === 0)
    return (
      <NavLink ref={linkRef} to={n.to} end={n.to === '/'} onClick={onNavigate} className={`${ROW} ${accent}`}>
        {bar}
        {icon}
        <span className="truncate">{n.label}</span>
      </NavLink>
    )

  return (
    <div>
      <div className="relative flex items-center">
        <NavLink
          ref={linkRef}
          to={kids[0]?.to ?? n.to}
          onClick={(e) => {
            // in the current section the click folds/unfolds the list (the page stays); from elsewhere it opens the
            // section on its first page and unfolds it
            if (active) {
              e.preventDefault()
              setOpen(n.to, !open, activeKey)
            } else {
              setOpen(n.to, true, activeKey)
              onNavigate()
            }
          }}
          className={`${ROW} pr-9 ${accent}`}
        >
          {bar}
          {icon}
          <span className="truncate">{n.label}</span>
        </NavLink>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={`${n.label}: bo'limlar`}
          onClick={() => setOpen(n.to, !open, activeKey)}
          className="absolute right-1 flex size-7 items-center justify-center rounded-md text-muted hover:bg-line-soft hover:text-ink"
        >
          <IconChevronDown size={16} className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      {/* height animation without measuring: a 0fr → 1fr grid row */}
      <div
        id={listId}
        inert={!open}
        aria-hidden={!open || undefined}
        className={`grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-out ${open ? 'visible grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0'}`}
      >
        <ul className="ml-[1.4rem] min-h-0 overflow-hidden border-l border-line pl-2">
          {kids.map((c) => (
            <li key={c.to} className="first:mt-0.5 last:mb-1">
              <ChildLink child={c} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function ChildLink({ child: c, onNavigate }: { child: NavChild; onNavigate: () => void }) {
  return (
    <NavLink
      to={c.to}
      end={c.end ?? false}
      onClick={onNavigate}
      className={({ isActive }) =>
        `relative flex h-8 items-center rounded-md px-2.5 text-[13px] transition-colors ${
          isActive ? 'bg-coat-soft/70 font-medium text-coat-strong' : 'text-muted hover:bg-line-soft hover:text-ink'
        }`
      }
    >
      {({ isActive }) => (
        <>
          {/* a dot on the guide line marks the current page */}
          <span
            aria-hidden="true"
            className={`absolute top-1/2 -left-[0.6rem] size-[7px] -translate-y-1/2 rounded-full border ${isActive ? 'border-coat bg-coat' : 'border-transparent'}`}
          />
          <span className="truncate">{c.navLabel ?? c.label}</span>
        </>
      )}
    </NavLink>
  )
}

/** Narrow rail: the icon opens (click or hover) a small panel with the section's pages. */
function RailFlyout({
  item: n,
  kids,
  active,
  accent,
  bar,
  icon,
  onNavigate,
}: {
  item: NavItem
  kids: readonly NavChild[]
  active: boolean
  accent: string
  bar: React.ReactNode
  icon: React.ReactNode
  onNavigate: () => void
}) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const hoverTimer = useRef<number>(0)
  const pressedBy = useRef('')
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!anchor.current?.contains(t) && !panel.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        anchor.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const hover = (v: boolean) => {
    window.clearTimeout(hoverTimer.current)
    hoverTimer.current = window.setTimeout(() => setOpen(v), v ? 120 : 220)
  }

  const onEnter = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') hover(true)
  }
  const onLeave = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') hover(false)
  }

  // a mouse has already opened the panel by hovering: its click keeps it open (toggling would close it under the
  // pointer, and the button looks dead). A finger or the keyboard has no hover, so there a press opens and closes.
  const onPress = (e: React.MouseEvent) => {
    window.clearTimeout(hoverTimer.current)
    const mouse = e.detail > 0 && pressedBy.current === 'mouse' // detail 0: Enter or Space
    setOpen((o) => mouse || !o)
  }

  return (
    <div onPointerEnter={onEnter} onPointerLeave={onLeave}>
      <button
        ref={anchor}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-current={active ? 'page' : undefined}
        title={n.label}
        onPointerDown={(e) => {
          pressedBy.current = e.pointerType
        }}
        onClick={onPress}
        className={`${ROW} justify-center px-0 ${accent}`}
      >
        {bar}
        {icon}
        <span className="sr-only">{n.label}</span>
      </button>
      <RailPanel anchor={anchor} panel={panel} open={open} menuId={menuId} title={n.label} rows={kids.length} onPointerEnter={onEnter} onPointerLeave={onLeave}>
        {kids.map((c) => (
          <ChildLink
            key={c.to}
            child={c}
            onNavigate={() => {
              window.clearTimeout(hoverTimer.current) // a pending hover must not open it again
              setOpen(false)
              onNavigate()
            }}
          />
        ))}
      </RailPanel>
    </div>
  )
}

function RailPanel({
  anchor,
  panel,
  open,
  menuId,
  title,
  rows,
  children,
  onPointerEnter,
  onPointerLeave,
}: {
  anchor: React.RefObject<HTMLButtonElement | null>
  panel: React.RefObject<HTMLDivElement | null>
  open: boolean
  menuId: string
  title: string
  rows: number
  children: React.ReactNode
  onPointerEnter: (e: React.PointerEvent) => void
  onPointerLeave: (e: React.PointerEvent) => void
}) {
  // to the right of the rail; portalled (the sidebar's transform and scroll box would clip a fixed child)
  const [rect, setRect] = useState<DOMRect | null>(null)
  useEffect(() => {
    if (!open) return
    const r = anchor.current?.getBoundingClientRect()
    if (!r) return
    const id = requestAnimationFrame(() => setRect(r))
    return () => cancelAnimationFrame(id)
  }, [open, anchor])
  if (!open || !rect) return null
  // beside its icon, but moved up as far as needed to keep the last page on a low screen
  const height = 48 + rows * 32 // heading and padding + h-8 links
  const top = Math.max(8, Math.min(rect.top - 8, window.innerHeight - height - 8))
  return createPortal(
    <div
      ref={panel}
      id={menuId}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className="fixed z-50 max-h-[calc(100dvh-1rem)] w-60 animate-rise overflow-y-auto rounded-lg border border-line bg-surface p-2 shadow-pop"
      style={{ left: rect.right + 10, top }}
    >
      <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold tracking-wider text-muted uppercase">{title}</p>
      <div className="ml-3 border-l border-line pl-2">{children}</div>
    </div>,
    document.body,
  )
}

