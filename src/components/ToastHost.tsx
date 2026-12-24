import { useState } from 'react'
import { createPortal } from 'react-dom'

import { IconAlert, IconCheck, IconClose, IconInfo } from '@/components/icons'
import { dismissToast, pauseToast, resumeToast, useToastStore } from '@/lib/toast'
import type { ToastItem, ToastTone } from '@/lib/toast'
import { useTopDialog } from '@/lib/topLayer'

const toneStyle: Record<
  ToastTone,
  { border: string; badge: string; bar: string; accent: string }
> = {
  ok: {
    border: 'border-ok/35',
    badge: 'bg-ok-soft text-ok ring-1 ring-ok/25',
    bar: 'bg-ok',
    accent: 'border-l-ok',
  },
  danger: {
    border: 'border-danger-line',
    badge: 'bg-danger-soft text-danger ring-1 ring-danger/25',
    bar: 'bg-danger',
    accent: 'border-l-danger',
  },
  warn: {
    border: 'border-warn-line',
    badge: 'bg-warn-soft text-warn ring-1 ring-warn/25',
    bar: 'bg-warn',
    accent: 'border-l-warn',
  },
  info: {
    border: 'border-coat-tint',
    badge: 'bg-coat-soft text-coat-strong ring-1 ring-coat/25',
    bar: 'bg-coat',
    accent: 'border-l-coat',
  },
}

const toneIcon = {
  ok: IconCheck,
  danger: IconAlert,
  warn: IconAlert,
  info: IconInfo,
}

function ToastCard({ item }: { item: ToastItem }) {
  const [paused, setPaused] = useState(false)
  const [shownFor] = useState(() => Date.now() - item.at)
  const s = toneStyle[item.tone]
  const Icon = toneIcon[item.tone]

  return (
    <div
      role={item.tone === 'danger' ? 'alert' : 'status'}
      onMouseEnter={() => {
        setPaused(true)
        pauseToast(item.id)
      }}
      onMouseLeave={() => {
        setPaused(false)
        resumeToast(item.id, 1800)
      }}
      className={`pointer-events-auto relative flex animate-rise items-center gap-3 overflow-hidden rounded-lg border border-l-4 bg-surface px-3.5 py-2.5 text-sm shadow-pop ${s.border} ${s.accent}`}
    >
      <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ${s.badge}`}>
        <Icon size={15} />
      </span>
      <span className="min-w-0 flex-1 font-medium text-ink">{item.message}</span>
      <button
        type="button"
        onClick={() => dismissToast(item.id)}
        aria-label="Xabarni yashirish"
        className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted transition-colors hover:bg-line-soft hover:text-ink"
      >
        <IconClose size={14} />
      </button>
      <span
        aria-hidden="true"
        style={{
          animationDuration: `${item.durationMs}ms`,
          animationDelay: `-${shownFor}ms`,
          animationPlayState: paused ? 'paused' : 'running',
        }}
        className={`absolute inset-x-0 bottom-0 h-0.5 origin-left animate-[toast-shrink_linear_forwards] opacity-70 ${s.bar}`}
      />
    </div>
  )
}

/** Top-center floating notifications (success, warning, error, info), drawn over an open window too. */
export function ToastHost() {
  const items = useToastStore((s) => s.items)
  const dialog = useTopDialog()
  if (items.length === 0) return null
  return createPortal(
    <div
      aria-label="Bildirishnomalar"
      className="pointer-events-none fixed top-4 left-1/2 z-50 flex w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 flex-col gap-2"
    >
      {items.map((t) => (
        <ToastCard key={t.id} item={t} />
      ))}
    </div>,
    dialog ?? document.body,
  )
}
