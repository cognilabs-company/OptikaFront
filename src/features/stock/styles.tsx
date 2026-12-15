import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { IconChevronRight } from '@/components/icons'

/** Number input inside a table cell: touch-sized (h-10), right aligned like the numbers around it. */
export const CELL_INPUT =
  'h-10 rounded-md border border-field bg-surface px-2 text-right text-sm tabular-nums text-ink focus:border-coat focus-visible:outline-offset-0 aria-invalid:border-danger disabled:bg-paper disabled:text-muted'

export const CHECK = 'size-4 shrink-0 accent-coat'
export const CHECK_LABEL = 'flex min-h-10 cursor-pointer items-center gap-2 text-sm text-ink'

/** Product name with a quiet second line (barcode, lot). */
export function ProductCell({ name, sub }: { name: string; sub?: ReactNode }) {
  return (
    <>
      <span className="font-medium text-ink">{name}</span>
      {sub ? <span className="block text-xs text-muted">{sub}</span> : null}
    </>
  )
}

/** Breadcrumb for detail pages; the page title below it is an h2 (the section's h1 is "Ombor"). */
export function DetailHeader({
  crumbs,
  title,
  titleId,
  badge,
  meta,
  children,
}: {
  crumbs: { label: string; to?: string }[]
  title: string
  titleId: string
  badge?: ReactNode
  meta?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="flex flex-col gap-1">
      <nav aria-label="Sahifa yo'li">
        <ol className="flex flex-wrap items-center gap-1 text-xs text-muted">
          {crumbs.map((c, i) => (
            <li key={`${c.label}-${i}`} className="flex items-center gap-1">
              {i > 0 && <IconChevronRight size={14} />}
              {c.to ? (
                <Link to={c.to} className="rounded-sm hover:text-ink hover:underline">
                  {c.label}
                </Link>
              ) : (
                <span aria-current="page" className="text-ink">
                  {c.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id={titleId} className="text-lg font-semibold text-ink">
          {title}
        </h2>
        {badge}
      </div>
      {meta && <p className="text-sm text-muted">{meta}</p>}
      {children}
    </header>
  )
}
