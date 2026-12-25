import type { ReactNode } from 'react'

import { IconRefresh } from '@/components/icons'
import { ThemeToggle } from '@/components/ThemeToggle'

/** One screen: title, one line under it, the light/dark and refresh buttons; the space at the bottom is for the fixed bar. */
export function TgScreen({
  title,
  subtitle,
  refreshing,
  onRefresh,
  children,
}: {
  title: ReactNode
  subtitle?: ReactNode
  refreshing: boolean
  onRefresh: () => void
  children: ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-4 pt-3 pb-[calc(6rem+var(--tg-safe-area-inset-bottom,0px))]">
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold tracking-tight break-words text-ink">{title}</h1>
          {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
        </div>
        <ThemeToggle className="min-h-11 min-w-11 shrink-0" />
        <button
          type="button"
          aria-label="Yangilash"
          aria-busy={refreshing || undefined}
          onClick={onRefresh}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface text-muted transition-colors active:bg-line-soft"
        >
          <IconRefresh size={18} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </header>
      {children}
    </main>
  )
}
