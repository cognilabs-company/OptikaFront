import { useId } from 'react'

import { useCurrentBranch } from '@/lib/currentBranch'
import { useUi } from '@/stores/ui'
import { confirmDiscard } from '@/lib/unsaved'
import { useSetParams } from '@/lib/urlParams'

export function BranchSelect() {
  const id = useId()
  const { branch, branches, isLoading } = useCurrentBranch()
  const setBranchId = useUi((s) => s.setBranchId)
  const setParams = useSetParams()

  if (isLoading) return <span className="text-sm text-muted">Filiallar…</span>
  if (branches.length === 0) return <span className="text-sm text-danger">Filial biriktirilmagan</span>

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm text-muted max-sm:sr-only">
        Filial
      </label>
      <select
        id={id}
        value={branch?.id ?? ''}
        onChange={(e) => {
          if (!confirmDiscard()) return
          setBranchId(e.target.value)
          setParams({}) // another branch's list starts on its first page
        }}
        disabled={branches.length === 1}
        className="rounded-md border border-field bg-surface px-2 py-1.5 text-sm disabled:bg-paper"
      >
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.code} · {b.name}
          </option>
        ))}
      </select>
    </div>
  )
}
