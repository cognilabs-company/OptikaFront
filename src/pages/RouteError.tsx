import { isRouteErrorResponse, useRouteError } from 'react-router-dom'

import { Button } from '@/components/ui'

/** Router-level error boundary: a Uzbek message, no stack traces for users. */
export function RouteError() {
  const error = useRouteError()
  if (import.meta.env.DEV) console.error(error)
  const notFound = isRouteErrorResponse(error) && error.status === 404
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-4 text-center">
      <h1 className="text-xl font-semibold text-ink">
        {notFound ? 'Sahifa topilmadi' : "Kutilmagan xato yuz berdi"}
      </h1>
      <p className="text-sm text-muted">Sahifani qayta yuklab ko'ring. Xato takrorlansa, administratorga xabar bering.</p>
      <Button onClick={() => window.location.reload()}>Qayta yuklash</Button>
    </main>
  )
}
