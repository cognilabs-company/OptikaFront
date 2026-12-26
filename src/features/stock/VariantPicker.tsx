import { useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'

import { errorMessage } from '@/api/errors'
import { allItems } from '@/api/paging'
import { useVariantPages, variantByBarcode } from '@/api/pos'
import type { Variant } from '@/api/types'
import { IconSearch } from '@/components/icons'
import { LoadMore } from '@/components/LoadMore'
import { LABEL } from '@/components/ui'
import { useDebounce } from '@/lib/useDebounce'
import { ScrollArea } from '@/components/ScrollArea'

/**
 * Picks a stockable product: type a name (results list) or scan a barcode (Enter).
 * Services are not stock and are left out.
 */
export function VariantPicker({
  branchId,
  onPick,
  label = 'Mahsulot qo\'shish: shtrix-kod (Enter) yoki nom',
  disabled = false,
}: {
  branchId: string
  onPick: (v: Variant) => void
  label?: string
  disabled?: boolean
}) {
  const inputId = useId()
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const q = useDebounce(text.trim(), 300)
  const listRef = useRef<HTMLDivElement>(null)
  const search = useVariantPages(branchId, q)
  const current = q === text.trim() && q.length >= 2 && search.data !== undefined
  const items = current ? allItems(search.data.pages).filter((v) => v.type !== 'service') : []
  const more = current && search.hasNextPage

  const pick = (v: Variant, clear = true) => {
    if (clear) setText('')
    if (v.type === 'service') {
      setMessage(`${v.name}: xizmat, omborda hisoblanmaydi`)
      return
    }
    setMessage(`Qo'shildi: ${v.name}`)
    onPick(v)
  }

  const onKeyDown = async (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setText('')
      return
    }
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    const code = text.trim()
    if (!code) return
    // the field is free at once: a scanner can send the next code while this one is looked up
    const single = items.length === 1 && !more ? items[0] : undefined
    setText('')
    try {
      const v = await variantByBarcode(code, branchId)
      if (v) pick(v, false)
      else if (single) pick(single, false)
      else setMessage(`"${code}" shtrix-kodli mahsulot topilmadi`)
    } catch (err) {
      setMessage(errorMessage(err))
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className={LABEL}>
        {label}
      </label>
      <div className="relative">
        <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          id={inputId}
          value={text}
          disabled={disabled}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => void onKeyDown(e)}
          className="h-12 w-full rounded-md border border-field bg-surface pr-3 pl-10 text-base text-ink placeholder:text-muted focus:border-coat focus-visible:outline-offset-0 disabled:bg-paper disabled:text-muted"
        />
        {(items.length > 0 || more) && (
          <ScrollArea
            viewportRef={listRef}
            className="absolute top-full z-10 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-line bg-surface shadow-pop"
          ><ul
            aria-label="Topilgan mahsulotlar"
            className="py-1"
          >
            {items.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-coat-soft focus-visible:bg-coat-soft focus-visible:outline-offset-[-2px]"
                  onClick={() => pick(v)}
                >
                  <span className="font-medium text-ink">{v.name}</span>
                  <span className="text-xs text-muted tabular-nums">{v.barcode ?? v.sku ?? ''}</span>
                </button>
              </li>
            ))}
          </ul>
            {more && (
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
      <p role="status" aria-live="polite" className="min-h-4 text-xs text-muted">
        {message}
      </p>
    </div>
  )
}
