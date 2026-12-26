import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import type { Branch } from '@/api/types'
import { useUi } from '@/stores/ui'

/**
 * Where the user works, derived (no effect/sync) from the choice kept in this browser and the branches the server
 * allows now: a branch taken away from the user is never sent (the server answers 403 to it).
 * - `branch`: the main one. The till and every new document write to it. The stored choice if still allowed,
 *   else the user's default branch, else the first allowed one.
 * - `shown`: the main one and the others ticked in the menu. Lists and reports cover them (Odoo's company picker).
 */
export function useCurrentBranch(): {
  branch: Branch | undefined
  branches: Branch[]
  shown: Branch[]
  shownIds: string[]
  isLoading: boolean
} {
  const me = useMe().data
  const { data: branches = [], isLoading } = useBranches(Boolean(me))
  const stored = useUi((s) => s.branchId)
  const ticked = useUi((s) => s.shownBranchIds)
  const branch =
    branches.find((b) => b.id === stored) ??
    branches.find((b) => b.id === me?.user.default_branch_id) ??
    branches[0]
  const shown = branches.filter((b) => b.id === branch?.id || ticked.includes(b.id))
  return { branch, branches, shown, shownIds: shown.map((b) => b.id), isLoading }
}

/**
 * The branches a page asks for. `choice`: its own "Filial" filter; '' (or a branch that isn't the user's) = the ones
 * ticked in the menu. An empty list = every branch of the user: then nothing is sent, so what belongs to no branch
 * (company accounts and entries) or to a closed one still counts.
 */
export function usePageBranches(choice = ''): string[] {
  const { branches, shownIds } = useCurrentBranch()
  if (branches.some((b) => b.id === choice)) return [choice]
  return shownIds.length === branches.length ? [] : shownIds
}

/** What '' means in a page's "Filial" filter. */
export function useShownLabel(): string {
  const { branches, shown } = useCurrentBranch()
  if (shown.length === branches.length) return 'Barcha filiallar'
  return shown.length === 1 ? `Menyudagi: ${shown[0]?.name}` : `Belgilangan ${shown.length} ta filial`
}

/** "Filial: Chilonzor" or "Filiallar: Chilonzor, Samarqand (asosiy: Chilonzor)" under a page's title. */
export function useBranchSubtitle(): string | undefined {
  const { branch, shown } = useCurrentBranch()
  if (!branch) return undefined
  if (shown.length === 1) return `Filial: ${branch.name}`
  const names = shown.length > 3 ? `${shown.length} ta` : shown.map((b) => b.name).join(', ')
  return `Filiallar: ${names} (asosiy: ${branch.name})`
}
