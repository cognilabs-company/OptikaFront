import { useId, useRef, useState } from 'react'

import { type VariantRow, useVariantFind } from '@/api/catalog'
import { errorMessage } from '@/api/errors'
import { allItems } from '@/api/paging'
import { FieldError } from '@/components/FieldError'
import { IconSearch } from '@/components/icons'
import { LoadMore } from '@/components/LoadMore'
import { Alert, FIELD, LABEL } from '@/components/ui'
import { formatMoney } from '@/lib/format'
import { useDebounce } from '@/lib/useDebounce'
import { ScrollArea } from '@/components/ScrollArea'

/** Type a name, SKU or barcode, pick a variant from the results. */
export function VariantFinder({
  label = 'Variant qidirish: nom, SKU yoki shtrix-kod',
  error,
  onPick,
}: {
  label?: string
  error?: string
  onPick: (v: VariantRow) => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const q = useDebounce(text.trim(), 300)
  const listRef = useRef<HTMLDivElement>(null)
  const search = useVariantFind(q)
  const items = q === text.trim() ? allItems(search.data?.pages) : []

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          id={id}
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
          autoComplete="off"
          placeholder="Kamida 2 ta belgi"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={`${FIELD} pl-9`}
        />
      </div>
      {error && <FieldError id={`${id}-err`}>{error}</FieldError>}
      {search.error && !search.data && <Alert>{errorMessage(search.error)}</Alert>}
      {q.length >= 2 && search.data && items.length === 0 && <p className="text-xs text-muted">Hech narsa topilmadi.</p>}
      {items.length > 0 && (
        <ScrollArea viewportRef={listRef} className="max-h-60 overflow-y-auto rounded-md border border-line bg-surface"><ul className="divide-y divide-line-soft">
          {items.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-coat-soft"
                onClick={() => {
                  onPick(v)
                  setText('')
                }}
              >
                <span className="min-w-0">
                  <span className="block truncate text-ink">{v.name}</span>
                  <span className="block truncate text-xs text-muted">{[v.sku, v.barcode].filter(Boolean).join(' · ') || '—'}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted">{formatMoney(v.price)}</span>
              </button>
            </li>
          ))}
        </ul>
          {search.hasNextPage && (
            <LoadMore
              viewport={listRef}
              loading={search.isFetching}
              failed={search.isFetchNextPageError}
              onMore={() => void search.fetchNextPage({ cancelRefetch: false })}
            />
          )}
        </ScrollArea>
      )}
    </div>
  )
}
