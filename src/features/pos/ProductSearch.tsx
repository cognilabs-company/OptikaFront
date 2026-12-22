import { useEffect, useId, useRef, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { useAvailability, useVariantSearch, variantByBarcode } from '@/api/pos'
import type { Register, Variant } from '@/api/types'
import { IconClose, IconSearch } from '@/components/icons'
import { Alert, Card, FIELD, Spinner } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { ProductThumb } from '@/features/catalog/ProductThumb'
import { playScanError, playScanOk } from '@/features/pos/posSound'

import { useDebounce } from '@/lib/useDebounce'
import { useUi } from '@/stores/ui'
import { formatMoney, formatQty, formatTime } from '@/lib/format'
import { ScrollArea } from '@/components/ScrollArea'

/**
 * Typing searches by name (debounced). Enter = exact barcode lookup (a scanner types the code and sends Enter).
 * The input is cleared before the lookup, so the next scan can start at once; scans are handled one at a time.
 * It is an ARIA combobox: ↓/↑ move through the results, Enter adds the highlighted one (with nothing highlighted,
 * Enter stays the barcode lookup, so a scanner works as before). Focus never leaves the input.
 */
export function ProductSearch({ register, active }: { register: Register; active: boolean }) {
  const id = useId()
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [dismissed, setDismissed] = useState(false)
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null)
  const [scanning, setScanning] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const q = useDebounce(text.trim(), 300)
  const add = useCart((s) => s.add)
  const saleNo = useCart((s) => s.saleNo)
  const cartCount = useCart((s) => s.lines.length)
  const search = useVariantSearch(register.branch_id, q)
  // results only for what is typed now (never a previous query's list)
  const found = q.length >= 2 && q === text.trim() ? (search.data ?? []) : []
  const needStock = register.show_stock_qty || register.hide_out_of_stock
  const stock = useAvailability(
    register.branch_id,
    found.map((v) => v.id),
    needStock,
  )
  // services have no stock; goods without stock are hidden only if the register says so
  const results =
    register.hide_out_of_stock && stock.data
      ? found.filter((v) => v.type === 'service' || Number(stock.data[v.id] ?? 0) > 0)
      : found
  // derived: a highlight that is no longer in the list means none
  const activeIndex = results.findIndex((v) => v.id === activeId)
  const highlighted = activeIndex >= 0 ? results[activeIndex] : undefined
  const listId = `${id}-list`
  const optionId = (vid: string) => `${id}-opt-${vid}`

  // back on the sale tab, unlocked after checkout, or a new sale started: ready for the next scan. Not over the
  // "paid" card: its Enter (new sale) and P (receipt) would be typed in here; a scan is caught without focus
  useEffect(() => {
    if (active && !useCart.getState().done) inputRef.current?.focus()
  }, [active, saleNo])

  // close the dropdown when clicking/tapping outside the search box
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setDismissed(true)
        setActiveId(null)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])

  // Derive visibility so deleting the last cart item hides "Savatga qo'shildi" immediately without cascading renders
  const visibleNotice = notice && (notice.error || cartCount > 0) ? notice : null

  // Auto-hide success notice after 4 seconds
  useEffect(() => {
    if (!visibleNotice || visibleNotice.error) return
    const timer = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [visibleNotice])

  const added = (v: Variant) => {
    add(v)
    playScanOk()
    // the time makes a repeated scan of the same product a new announcement
    setNotice({ error: false, text: `Savatga qo'shildi: ${v.name} (${formatTime(new Date())})` })
  }

  /** Chosen from the list: the typed name is done with. */
  const pick = (v: Variant) => {
    added(v)
    setText('')
    setActiveId(null)
    inputRef.current?.focus()
  }

  // scans queue up: a scanner can send the next code before the previous lookup returns
  const queue = useRef<string[]>([])
  const draining = useRef(false)
  const drain = async () => {
    if (draining.current) return
    draining.current = true
    setScanning(true)
    try {
      for (let code = queue.current.shift(); code !== undefined; code = queue.current.shift()) {
        try {
          const v = await variantByBarcode(code, register.branch_id)
          // never clears the input here: the next scan may already be typing into it
          if (v) added(v)
          else {
            playScanError()
            setNotice({ error: true, text: `"${code}" shtrix-kodli mahsulot topilmadi` })
          }
        } catch (err) {
          playScanError()
          setNotice({ error: true, text: errorMessage(err) })
        }
      }
    } finally {
      draining.current = false
      setScanning(false)
    }
  }

  const onKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setText('')
      setActiveId(null)
      return
    }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && results.length > 0) {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      const next =
        activeIndex < 0 ? (step > 0 ? 0 : results.length - 1) : (activeIndex + step + results.length) % results.length
      const v = results[next]
      setActiveId(v?.id ?? null)
      if (v) document.getElementById(optionId(v.id))?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    if (highlighted) {
      pick(highlighted)
      return
    }
    const code = text.trim()
    if (!code) return
    setText('')
    queue.current.push(code)
    await drain()
  }

  // Global HID barcode scanner safety net: if the cashier clicked outside the search input and scans a product,
  // capture the fast burst of characters + Enter and send it straight to barcode lookup.
  const drainRef = useRef(drain)
  useEffect(() => {
    drainRef.current = drain
  })
  useEffect(() => {
    if (!active) return
    let buffer = ''
    let lastAt = 0
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (document.querySelector('dialog[open]')) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
      const now = Date.now()
      if (now - lastAt > 75) buffer = ''
      lastAt = now
      if (e.key === 'Enter') {
        if (buffer.length >= 4) {
          e.preventDefault()
          const code = buffer.trim()
          buffer = ''
          if (code) {
            queue.current.push(code)
            void drainRef.current()
          }
        } else {
          buffer = ''
        }
        return
      }
      if (e.key.length === 1) {
        buffer += e.key
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])

  const posMode = useUi((s) => s.posMode)
  const showResults = !dismissed && results.length > 0
  return (
    <Card className={`flex flex-col gap-2 ${posMode ? 'p-3' : 'p-4'}`}>
      <label htmlFor={id} className={posMode ? 'sr-only' : 'text-sm font-medium text-ink'}>
        Mahsulot: shtrix-kod (Enter) yoki nom
      </label>
      <div ref={wrapRef} className="relative">
        <IconSearch size={20} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
        <input
          id={id}
          ref={inputRef}
          value={text}
          onFocus={() => setDismissed(false)}
          onChange={(e) => {
            setText(e.target.value)
            setDismissed(false)
            setActiveId(null)
          }}
          onKeyDown={(e) => void onKeyDown(e)}
          autoComplete="off"
          spellCheck={false}
          name="product-search"
          role="combobox"
          aria-expanded={showResults}
          aria-controls={showResults ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={highlighted ? optionId(highlighted.id) : undefined}
          aria-describedby={`${id}-status`}
          className={`${FIELD} h-12 pl-11 text-base ${text ? 'pr-16' : 'pr-10'}`}
          placeholder="Skanerlang yoki yozing…"
        />
        {(scanning || search.isFetching) && (
          <Spinner
            className={`absolute top-1/2 size-4 -translate-y-1/2 text-muted ${text ? 'right-11' : 'right-3'}`}
          />
        )}
        {text && (
          <button
            type="button"
            aria-label="Qidiruvni tozalash"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setText('')
              setDismissed(false)
              setActiveId(null)
              inputRef.current?.focus()
            }}
            className="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 touch-manipulation items-center justify-center rounded-md text-muted transition-colors hover:bg-line-soft hover:text-ink active:scale-95"
          >
            <IconClose size={16} />
          </button>
        )}
        {showResults && (
          <ScrollArea className="absolute inset-x-0 top-full z-20 mt-1 max-h-96 overflow-y-auto rounded-lg border border-line bg-surface shadow-pop"><ul
            id={listId}
            role="listbox"
            aria-label="Topilgan mahsulotlar"
            className="py-1"
          >
            {results.map((v) => {
              const onHand = stock.data?.[v.id]
              const isActive = v.id === highlighted?.id
              return (
                <li
                  key={v.id}
                  id={optionId(v.id)}
                  role="option"
                  aria-selected={isActive}
                  // mousedown would blur the input: keep focus there for the next scan.
                  // mousemove, not mouseenter: a list appearing under a resting pointer must not pre-select an item
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(v)}
                  onMouseMove={() => setActiveId(v.id)}
                  className={`mx-1 flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 ${isActive ? 'bg-coat-soft outline-2 -outline-offset-2 outline-coat' : ''}`}
                >
                  <ProductThumb src={v.thumb_url} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{v.name}</span>
                    <span className="block truncate text-xs text-muted">
                      {[v.combination, v.barcode].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {register.show_stock_qty && v.type !== 'service' && (
                    <span className="text-xs text-muted">qoldiq: {onHand ? formatQty(onHand) : '0'}</span>
                  )}
                  <span className="text-sm font-semibold whitespace-nowrap text-ink tabular-nums">
                    {formatMoney(v.price)}
                  </span>
                </li>
              )
            })}
          </ul></ScrollArea>
        )}
      </div>
      <p id={`${id}-status`} aria-live="polite" className="min-h-5 text-sm">
        {visibleNotice && !visibleNotice.error && <span className="text-ok">{visibleNotice.text}</span>}
        {scanning && <span className="sr-only">Qidirilmoqda…</span>}
        {q.length >= 2 && search.isSuccess && found.length > 0 && (
          <span className="sr-only">{results.length} ta natija</span>
        )}
      </p>
      {visibleNotice?.error && <Alert>{visibleNotice.text}</Alert>}
      {search.isError && <Alert>{errorMessage(search.error)}</Alert>}
      {q.length >= 2 && q === text.trim() && search.isSuccess && results.length === 0 && (
        <p className="text-sm text-muted">Hech narsa topilmadi</p>
      )}
    </Card>
  )
}
