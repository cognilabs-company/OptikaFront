import type { ReactNode } from 'react'

/** A whole-screen message: the app cannot go on until the person does something. */
export function TgMessage({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode
  title: string
  text?: string
  action?: ReactNode
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-3 p-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-coat-soft text-coat">{icon}</span>
      <h1 className="text-lg font-semibold text-balance text-ink">{title}</h1>
      {text && <p className="text-sm text-pretty text-muted">{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </main>
  )
}
