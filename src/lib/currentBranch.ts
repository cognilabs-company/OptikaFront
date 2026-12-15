import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import type { Branch } from '@/api/types'
import { useUi } from '@/stores/ui'

/**
 * The branch the user works in, derived (no effect/sync): the stored choice if still allowed,
 * else the user's default branch, else the first allowed one.
 */
export function useCurrentBranch(): { branch: Branch | undefined; branches: Branch[]; isLoading: boolean } {
  const me = useMe().data
  const { data: branches = [], isLoading } = useBranches(Boolean(me))
  const stored = useUi((s) => s.branchId)
  const branch =
    branches.find((b) => b.id === stored) ??
    branches.find((b) => b.id === me?.user.default_branch_id) ??
    branches[0]
  return { branch, branches, isLoading }
}
