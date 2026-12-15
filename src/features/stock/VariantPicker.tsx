import { useState } from 'react'
import type { KeyboardEvent } from 'react'

import { errorMessage } from '@/api/errors'
import { useVariantSearch, variantByBarcode } from '@/api/pos'
import type { Variant } from '@/api/types'
import { TextField } from '@/components/ui'
import { useDebounce } from '@/lib/useDebounce'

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
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const q = useDebounce(text.trim(), 300)
  const search = useVariantSearch(branchId, q)
  const items = q === text.trim() && q.length >= 2 ? (search.data ?? []).filter((v) => v.type !== 'service') : []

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
    const single = items.length === 1 ? items[0] : undefined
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
    <div className="relative flex flex-col gap-1">
      <TextField
        label={label}
        value={text}
        disabled={disabled}
        autoComplete="off"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => void onKeyDown(e)}
      />
      <p role="status" aria-live="polite" className="min-h-4 text-xs text-muted">
        {message}
      </p>
      {items.length > 0 && (
        <ul
          aria-label="Topilgan mahsulotlar"
          className="absolute top-[4.5rem] z-10 max-h-72 w-full overflow-auto rounded-md border border-line bg-surface shadow-pop"
        >
          {items.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                className="flex w-full justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-coat-soft focus-visible:bg-coat-soft focus-visible:outline-offset-[-2px]"
                onClick={() => pick(v)}
              >
                <span>{v.name}</span>
                <span className="text-muted">{v.barcode ?? v.sku ?? ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
