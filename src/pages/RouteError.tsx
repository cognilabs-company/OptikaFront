import { isRouteErrorResponse, useRouteError } from 'react-router-dom'

import { IconAlert, IconRefresh, IconSearch } from '@/components/icons'
import { Button } from '@/components/ui'

/** Router-level error boundary: a Uzbek message, no stack traces for users. */
export function RouteError() {
  const error = useRouteError()
  if (import.meta.env.DEV) console.error(error)
  const notFound = isRouteErrorResponse(error) && error.status === 404
  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper p-4">
      <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-lg border border-line bg-surface p-8 text-center">
        <span
          className={`mb-1 flex size-12 items-center justify-center rounded-full ${notFound ? 'bg-coat-soft text-coat' : 'bg-danger-soft text-danger'}`}
        >
          {notFound ? <IconSearch size={24} /> : <IconAlert size={24} />}
        </span>
        <h1 className="text-xl font-semibold text-ink">
          {notFound ? 'Sahifa topilmadi' : 'Kutilmagan xato yuz berdi'}
        </h1>
        <p className="text-sm text-muted">
          Sahifani qayta yuklab ko'ring. Xato takrorlansa, administratorga xabar bering.
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button icon={<IconRefresh size={16} />} onClick={() => window.location.reload()}>
            Qayta yuklash
          </Button>
          <a
            href="/"
            className="inline-flex h-10 items-center rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-field hover:bg-paper"
          >
            Bosh sahifa
          </a>
        </div>
      </div>
    </main>
  )
}
