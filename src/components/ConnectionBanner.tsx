import { useEffect } from 'react'

import { IconCheck, IconRefresh } from '@/components/icons'
import { initConnectionMonitor, probeConnection, useConnectionStore } from '@/lib/connection'

function isCustomerDisplayRoute(): boolean {
  if (typeof window === 'undefined') return false
  return window.location.pathname.startsWith('/pos/display')
}

/**
 * Non-intrusive floating connectivity pill (zero layout shift / zero scroll).
 * Hidden on the customer-facing `/pos/display` monitor, which works over local BroadcastChannel.
 */
export function ConnectionBanner() {
  const status = useConnectionStore((s) => s.status)
  const reason = useConnectionStore((s) => s.reason)
  const probing = useConnectionStore((s) => s.probing)

  useEffect(() => {
    if (isCustomerDisplayRoute()) return undefined
    return initConnectionMonitor()
  }, [])

  if (status === 'online' || isCustomerDisplayRoute()) return null

  const restored = status === 'restored'
  const text = restored
    ? reason === 'network'
      ? 'Internet tiklandi'
      : 'Server bilan aloqa tiklandi'
    : reason === 'network'
      ? 'Internet uzildi — qayta ulanmoqda…'
      : "Server bilan aloqa yo'q — tekshirilmoqda…"

  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 z-[60] max-w-[calc(100vw-1.5rem)] -translate-x-1/2 max-md:bottom-20">
      <div
        role={restored ? 'status' : 'alert'}
        aria-live={restored ? 'polite' : 'assertive'}
        className={`pointer-events-auto flex animate-rise items-center gap-2.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shadow-pop ${
          restored
            ? 'border-ok/35 bg-ok-soft text-ok'
            : reason === 'network'
              ? 'border-danger-line bg-danger-soft text-danger'
              : 'border-warn-line bg-warn-soft text-warn'
        }`}
      >
        {restored ? (
          <IconCheck size={14} className="shrink-0" />
        ) : (
          <span
            aria-hidden="true"
            className={`size-2 shrink-0 animate-pulse rounded-full ${
              reason === 'network' ? 'bg-danger' : 'bg-warn'
            }`}
          />
        )}
        <span className="truncate">{text}</span>
        {!restored && (
          <button
            type="button"
            disabled={probing}
            onClick={() => void probeConnection()}
            className="ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-full border border-current/25 bg-surface/75 px-2 py-0.5 text-xs font-semibold transition-colors hover:bg-surface disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
          >
            <IconRefresh size={12} className={probing ? 'animate-spin' : undefined} />
            Tekshirish
          </button>
        )}
      </div>
    </div>
  )
}
