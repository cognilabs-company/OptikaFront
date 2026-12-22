import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'

/**
 * Our own scrollbar (the browser's is hidden app-wide in index.css). Scrolling stays native (wheel, touch,
 * keyboard, scrollIntoView); only the bar is drawn by us: a thin rounded thumb in the design's colours that
 * thickens on hover and can be dragged. Classes for the box (border, radius, background) go on the outer
 * element; `overflow-*` classes in `className` are moved to the scrolling viewport.
 */
export function ScrollArea({
  children,
  className = '',
  viewportClassName = '',
  viewportRef,
  ...rest
}: {
  children: ReactNode
  className?: string
  viewportClassName?: string
  viewportRef?: RefObject<HTMLDivElement | null>
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children' | 'className'>) {
  const own = useRef<HTMLDivElement>(null)
  const view = viewportRef ?? own
  const outer = className
    .split(/\s+/)
    .filter((c) => c && !/^overflow(-[xy])?-/.test(c))
    .join(' ')
  const overflow = className.split(/\s+/).filter((c) => /^overflow(-[xy])?-/.test(c))
  const axis = overflow.length === 0 ? 'overflow-auto' : overflow.join(' ')
  // the caller's position wins: a dropdown passes `absolute`, and a second `relative` would put it back in the flow
  const positioned = /(^|\s)(absolute|fixed|sticky)(\s|$)/.test(outer)
  return (
    <div className={`${positioned ? '' : 'relative '}min-w-0 ${outer}`} {...rest}>
      {/* relative: an absolutely placed child (sr-only text) scrolls and is clipped here, it must not widen the page */}
      <div ref={view} className={`relative h-full max-h-[inherit] rounded-[inherit] ${axis} ${viewportClassName}`}>
        {children}
      </div>
      <Bars viewport={view} />
    </div>
  )
}

interface Metrics {
  x: { size: number; pos: number } | null
  y: { size: number; pos: number } | null
}

function measure(el: HTMLElement): Metrics {
  const { scrollWidth: sw, clientWidth: cw, scrollLeft: sl, scrollHeight: sh, clientHeight: ch, scrollTop: st } = el
  const bar = (scroll: number, client: number, offset: number) => {
    if (scroll <= client + 1) return null
    const size = Math.max(28, (client / scroll) * client)
    return { size, pos: (offset / (scroll - client)) * (client - size) }
  }
  return { x: bar(sw, cw, sl), y: bar(sh, ch, st) }
}

/** The thumbs of one scrolling element: they follow its scroll position and size changes. */
function Bars({ viewport }: { viewport: RefObject<HTMLElement | null> }) {
  const [m, setM] = useState<Metrics>({ x: null, y: null })
  const [active, setActive] = useState(false)
  const hide = useRef<number>(0)

  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const update = () => setM(measure(el)) // the ResizeObserver below also gives the first measurement
    const onScroll = () => {
      update()
      setActive(true)
      window.clearTimeout(hide.current)
      hide.current = window.setTimeout(() => setActive(false), 900)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    for (const c of Array.from(el.children)) ro.observe(c)
    const mo = new MutationObserver(update) // rows added, a table widened
    mo.observe(el, { childList: true, subtree: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
      mo.disconnect()
      window.clearTimeout(hide.current)
    }
  }, [viewport])

  const drag = (axis: 'x' | 'y') => (e: React.PointerEvent) => {
    const el = viewport.current
    const bar = m[axis]
    if (!el || !bar) return
    e.preventDefault()
    e.stopPropagation()
    const start = axis === 'x' ? e.clientX : e.clientY
    const startScroll = axis === 'x' ? el.scrollLeft : el.scrollTop
    const client = axis === 'x' ? el.clientWidth : el.clientHeight
    const scroll = axis === 'x' ? el.scrollWidth : el.scrollHeight
    const ratio = (scroll - client) / Math.max(1, client - bar.size)
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const d = ((axis === 'x' ? ev.clientX : ev.clientY) - start) * ratio
      if (axis === 'x') el.scrollLeft = startScroll + d
      else el.scrollTop = startScroll + d
    }
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
  }

  const shown = active ? 'opacity-100' : 'opacity-60'
  return (
    <>
      {m.y && (
        <div className={`group/bar absolute top-1 right-0.5 bottom-1 z-10 w-2.5 transition-opacity ${shown} hover:opacity-100`} aria-hidden="true">
          <div
            onPointerDown={drag('y')}
            className="absolute right-0.5 w-1.5 cursor-grab rounded-full bg-thumb transition-[width,background-color] group-hover/bar:w-2 hover:bg-thumb-hover active:cursor-grabbing"
            style={{ height: m.y.size, transform: `translateY(${m.y.pos}px)` }}
          />
        </div>
      )}
      {m.x && (
        <div className={`group/bar absolute right-1 bottom-0.5 left-1 z-10 h-2.5 transition-opacity ${shown} hover:opacity-100`} aria-hidden="true">
          <div
            onPointerDown={drag('x')}
            className="absolute bottom-0.5 h-1.5 cursor-grab rounded-full bg-thumb transition-[height,background-color] group-hover/bar:h-2 hover:bg-thumb-hover active:cursor-grabbing"
            style={{ width: m.x.size, transform: `translateX(${m.x.pos}px)` }}
          />
        </div>
      )}
    </>
  )
}

/** The page's own vertical scrollbar (the document scrolls; the browser's bar is hidden). Mounted once in the layout. */
export function DocumentScrollbar() {
  const [bar, setBar] = useState<{ size: number; pos: number } | null>(null)
  const [active, setActive] = useState(false)
  const hide = useRef<number>(0)

  useEffect(() => {
    const doc = document.documentElement
    const update = () => {
      const sh = doc.scrollHeight
      const ch = window.innerHeight
      if (sh <= ch + 1) return setBar(null)
      const size = Math.max(40, (ch / sh) * ch)
      setBar({ size, pos: (window.scrollY / (sh - ch)) * (ch - size) })
    }
    const onScroll = () => {
      update()
      setActive(true)
      window.clearTimeout(hide.current)
      hide.current = window.setTimeout(() => setActive(false), 900)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', update)
    const ro = new ResizeObserver(update)
    ro.observe(document.body)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', update)
      ro.disconnect()
      window.clearTimeout(hide.current)
    }
  }, [])

  if (!bar) return null
  const drag = (e: React.PointerEvent) => {
    e.preventDefault()
    const start = e.clientY
    const startScroll = window.scrollY
    const ratio = (document.documentElement.scrollHeight - window.innerHeight) / Math.max(1, window.innerHeight - bar.size)
    const target = e.currentTarget as HTMLElement
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => window.scrollTo({ top: startScroll + (ev.clientY - start) * ratio })
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
  }
  return (
    <div
      className={`group/doc fixed top-0 right-0 bottom-0 z-40 w-3 transition-opacity ${active ? 'opacity-100' : 'opacity-50'} hover:opacity-100 max-md:pointer-events-none`}
      aria-hidden="true"
    >
      <div
        onPointerDown={drag}
        className="absolute right-0.5 w-1.5 cursor-grab rounded-full bg-thumb transition-[width,background-color] group-hover/doc:w-2 hover:bg-thumb-hover active:cursor-grabbing"
        style={{ height: bar.size, transform: `translateY(${bar.pos}px)` }}
      />
    </div>
  )
}
