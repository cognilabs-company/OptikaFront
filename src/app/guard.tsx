import type { ReactNode } from 'react'

import { RequirePerm } from '@/features/auth/RequireAuth'

/** A route element shown only to users with any one of the permissions (mirrors backend `require`). */
export const guard = (perms: readonly string[], page: ReactNode) => <RequirePerm perms={perms}>{page}</RequirePerm>
