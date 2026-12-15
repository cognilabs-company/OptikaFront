import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { useMe, wasLoggedOut } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { Alert, Button, FullPageSpinner } from '@/components/ui'
import { hasAnyPerm } from '@/lib/permissions'

export function RequireAuth({ children }: { children: ReactNode }) {
  const me = useMe()
  const location = useLocation()
  if (me.isPending) return <FullPageSpinner />
  // only when there is no session data at all: a failed background refetch keeps the user working
  if (me.isError && me.data === undefined) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-4">
        <Alert>{errorMessage(me.error)}</Alert>
        <Button variant="secondary" onClick={() => void me.refetch()}>
          Qayta urinish
        </Button>
      </main>
    )
  }
  if (!me.data) {
    const from = wasLoggedOut() ? undefined : { from: location.pathname + location.search }
    return <Navigate to="/login" replace state={from} />
  }
  return children
}

/** Hides a page from users without any of the permissions (the backend enforces them anyway). */
export function RequirePerm({ perms, children }: { perms: readonly string[]; children: ReactNode }) {
  const me = useMe().data
  if (!hasAnyPerm(me, perms)) {
    return (
      <div className="p-6">
        <Alert>Bu bo'limga ruxsatingiz yo'q</Alert>
      </div>
    )
  }
  return children
}
