import { type RefObject, useEffect, useRef } from 'react'

import { Button, Spinner } from '@/components/ui'

/**
 * The end of a list that grows by itself: the next page is asked for shortly before this comes into view, so the person
 * just keeps scrolling. After a failure it waits for a press instead of asking again and again.
 */
export function LoadMore({
  viewport,
  loading,
  failed,
  onMore,
}: {
  viewport: RefObject<HTMLElement | null>
  loading: boolean
  failed: boolean
  onMore: () => void
}) {
  const end = useRef<HTMLDivElement>(null)
  const latest = useRef(onMore)
  useEffect(() => {
    latest.current = onMore
  })
  // watched anew after every page: the end may still be in view, and then nothing would "enter" it
  useEffect(() => {
    if (!end.current || loading || failed) return
    const io = new IntersectionObserver((seen) => seen.some((e) => e.isIntersecting) && latest.current(), {
      root: viewport.current,
      rootMargin: '300px',
    })
    io.observe(end.current)
    return () => io.disconnect()
  }, [viewport, loading, failed])
  return (
    <div ref={end} className="flex min-h-12 items-center justify-center gap-2 px-4 py-2 text-sm text-muted">
      {failed && !loading ? (
        <>
          Qolganlari yuklanmadi
          {/* mousedown would take the focus from the search box */}
          <Button variant="secondary" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={onMore}>
            Qayta urinish
          </Button>
        </>
      ) : (
        <>
          <Spinner className="size-4" /> Yuklanmoqda…
        </>
      )}
    </div>
  )
}
