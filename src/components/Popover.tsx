import { type ReactNode, type RefObject, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { ScrollArea } from '@/components/ScrollArea'

/**
 * A layer anchored under (or above, when there is no room) a trigger. Rendered in a portal with fixed
 * positioning, so a table's overflow or a card's border never clips it; follows scroll and resize.
 */
export function Popover({
  anchor,
  open,
  children,
  minWidth = 'anchor',
  align = 'start',
  className = '',
  panelRef,
  ...rest
}: {
  panelRef?: RefObject<HTMLDivElement | null>
  anchor: RefObject<HTMLElement | null>
  open: boolean
  children: ReactNode
  minWidth?: 'anchor' | number
  align?: 'start' | 'end'
  className?: string
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'children' | 'className'>) {
  const [pos, setPos] = useState<{
    top?: number
    bottom?: number
    left?: number
    right?: number
    width: number
    maxH: number
    target: Element
  } | null>(null)

  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const el = anchor.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      const below = vh - r.bottom - 8
      const above = r.top - 8
      const up = below < 240 && above > below
      const horizontal =
        align === 'end' ? { right: Math.max(8, window.innerWidth - r.right) } : { left: Math.max(8, r.left) }
      setPos({
        ...(up ? { bottom: vh - r.top + 4 } : { top: r.bottom + 4 }),
        ...horizontal,
        width: minWidth === 'anchor' ? r.width : minWidth,
        maxH: Math.max(160, Math.min(360, (up ? above : below) - 4)),
        target: el.closest('dialog') ?? document.body,
      })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, anchor, minWidth, align])

  if (!open || !pos) return null
  return createPortal(
    <div
      {...rest}
      ref={panelRef}
      className="fixed z-50 animate-rise overflow-hidden rounded-lg border border-line bg-surface shadow-pop"
      style={{ top: pos.top, bottom: pos.bottom, left: pos.left, right: pos.right, minWidth: pos.width }}
    >
      <ScrollArea className={`overflow-y-auto ${className}`} style={{ maxHeight: pos.maxH }}>
        {children}
      </ScrollArea>
    </div>,
    pos.target,
  )
}
