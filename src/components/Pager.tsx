import { Button } from '@/components/ui'

/** Prev/next paging for the backend's {items, total, limit, offset} pages. */
export function Pager({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number
  limit: number
  offset: number
  onChange: (offset: number) => void
}) {
  if (total <= limit) return null
  const from = offset + 1
  const to = Math.min(offset + limit, total)
  return (
    <nav aria-label="Sahifalar" className="flex items-center justify-end gap-2 text-sm text-muted">
      <span>
        {from}–{to} / {total}
      </span>
      <Button variant="secondary" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
        Oldingi
      </Button>
      <Button variant="secondary" disabled={to >= total} onClick={() => onChange(offset + limit)}>
        Keyingi
      </Button>
    </nav>
  )
}
