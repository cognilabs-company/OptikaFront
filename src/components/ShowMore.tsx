import { useRef } from 'react'

import { Button } from '@/components/ui'
import { formatQty } from '@/lib/format'
import { SHOW_STEP } from '@/lib/useShowMore'

/**
 * "Ko'rsatildi: 200 / 3 450" and a button for the next step. Stays mounted once a table was cut, so the last click
 * moves focus to the counter instead of dropping it to <body>.
 */
export function ShowMore({
  shown,
  total,
  onMore,
  step = SHOW_STEP,
}: {
  shown: number
  total: number
  onMore: () => void
  step?: number
}) {
  const status = useRef<HTMLParagraphElement>(null)
  if (total <= step) return null
  const all = shown >= total
  return (
    <div className="flex items-center gap-3 text-sm text-muted">
      <p ref={status} tabIndex={-1} aria-live="polite" className="focus-visible:outline-offset-2">
        {all
          ? `Hammasi ko'rsatildi: ${formatQty(String(total))}`
          : `Ko'rsatildi: ${formatQty(String(shown))} / ${formatQty(String(total))}`}
      </p>
      {!all && (
        <Button
          variant="secondary"
          onClick={() => {
            if (shown + step >= total) status.current?.focus() // the button is about to disappear
            onMore()
          }}
        >
          Yana ko'rsatish
        </Button>
      )}
    </div>
  )
}
