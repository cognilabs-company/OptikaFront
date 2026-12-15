import type { ReactNode } from 'react'

import { errorMessage } from '@/api/errors'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'

/** The four states of a list in one place: loading, error (retry), empty (icon + hint), data. */
export function ListShell({
  query,
  empty,
  isEmpty,
  children,
}: {
  query: { isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }
  empty: { icon: ReactNode; title: string; hint: string; action?: ReactNode }
  isEmpty: boolean
  children: ReactNode
}) {
  if (query.isError) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
  if (query.isPending) return <SkeletonRows />
  if (isEmpty) return <EmptyState icon={empty.icon} title={empty.title} hint={empty.hint} action={empty.action} />
  return <>{children}</>
}
