import { IconBuilding } from '@/components/icons'
import { Select } from '@/components/Select'
import { useCurrentBranch } from '@/lib/currentBranch'
import { confirmDiscard } from '@/lib/unsaved'
import { useSetParams } from '@/lib/urlParams'
import { useUi } from '@/stores/ui'

/** The working branch. `compact`: the narrow menu rail shows only the branch code. */
export function BranchSelect({ compact = false }: { compact?: boolean }) {
  const { branch, branches, isLoading } = useCurrentBranch()
  const setBranchId = useUi((s) => s.setBranchId)
  const setParams = useSetParams()

  if (isLoading) return <span className="text-sm text-muted">Filiallar…</span>
  if (branches.length === 0) return <span className="text-sm text-danger">Filial biriktirilmagan</span>

  return (
    <Select
      label="Filial"
      hideLabel
      icon={compact ? undefined : <IconBuilding size={16} />}
      className="w-full"
      valueLabel={compact ? branch?.code : undefined}
      value={branch?.id ?? ''}
      disabled={branches.length === 1}
      options={branches.map((b) => ({ value: b.id, label: `${b.code} · ${b.name}` }))}
      onChange={(id) => {
        void confirmDiscard().then((ok) => {
          if (!ok) return
          setBranchId(id)
          setParams({}) // another branch's list starts on its first page
        })
      }}
    />
  )
}
