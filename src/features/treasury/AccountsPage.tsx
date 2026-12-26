import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { type FinAccount, useFinAccounts, useSaveFinAccount } from '@/api/treasury'
import { useBranches } from '@/api/branches'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconBank, IconEdit, IconPlus, IconWallet } from '@/components/icons'
import { Badge, Button, Card, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { FormFooter } from '@/features/accounting/common'
import { moneyIn, useBranchNames } from '@/features/accounting/helpers'
import { usePageBranches } from '@/lib/currentBranch'
import { hasPerm } from '@/lib/permissions'

import { CURRENCIES, FIN_TYPE_LABEL } from './labels'

export function AccountsPage() {
  const me = useMe().data
  const canRead = hasPerm(me, 'treasury.read')
  const canManage = hasPerm(me, 'treasury.manage')
  const accounts = useFinAccounts()
  const branchName = useBranchNames()
  const [editing, setEditing] = useState<FinAccount | 'new' | null>(null)
  const branchIds = usePageBranches()
  // the company's own accounts belong to no branch: always here
  const data = (accounts.data ?? []).filter((a) => !a.branch_id || branchIds.length === 0 || branchIds.includes(a.branch_id))
  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <div className="flex justify-end">
          <Button icon={<IconPlus size={16} />} onClick={() => setEditing('new')}>
            Yangi hisob
          </Button>
        </div>
      )}
      {accounts.isError && <ErrorState message={errorMessage(accounts.error)} onRetry={() => void accounts.refetch()} />}
      {accounts.isPending && <SkeletonRows rows={4} />}
      {accounts.data && data.length === 0 && <EmptyState icon={<IconWallet size={22} />} title="Hisob yo'q" hint="Kassa, bank va terminal hisoblari shu yerda ko'rinadi." />}
      {data.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((a) => (
            <li key={a.id}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-coat-soft text-coat-strong">
                    {a.type === 'bank' || a.type === 'card' ? <IconBank size={18} /> : <IconWallet size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-sm font-semibold text-ink">{a.name}</h2>
                    <p className="text-xs text-muted">
                      {FIN_TYPE_LABEL[a.type]} · {a.branch_id ? branchName(a.branch_id) : 'Kompaniya'} · hisob {a.gl_account}
                    </p>
                  </div>
                  {!a.is_active && <Badge tone="muted">Nofaol</Badge>}
                </div>
                <div>
                  <p className="text-2xl font-semibold text-ink tabular-nums">
                    {a.balance == null
                      ? '—'
                      : a.currency !== 'UZS' && a.balance_currency != null
                        ? moneyIn(a.balance_currency, a.currency)
                        : moneyIn(a.balance, 'UZS')}
                  </p>
                  {/* balance = so'mdagi qiymat; balance_currency = hisob o'z valyutasidagi summa (API shunday qaytaradi) */}
                  {a.balance != null && a.currency !== 'UZS' && <p className="text-xs text-muted">so'mda: {moneyIn(a.balance, 'UZS')}</p>}
                </div>
                {(canRead || canManage) && (
                  <div className="mt-auto flex flex-wrap items-center gap-2 text-sm">
                    {canRead && (
                      <Link className="font-medium text-coat hover:underline" to={`/treasury/statement?account=${a.id}`}>
                        Kassa kitobi
                      </Link>
                    )}
                    {canManage && (
                      <Button className="ml-auto" variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(a)} aria-label={`${a.name} hisobini tahrirlash`}>
                        Tahrirlash
                      </Button>
                    )}
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      <AccountModal key={editing === 'new' ? 'new' : (editing?.id ?? 'none')} editing={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function AccountModal({ editing, onClose }: { editing: FinAccount | 'new' | null; onClose: () => void }) {
  const save = useSaveFinAccount()
  const branches = useBranches().data ?? []
  const a = editing && editing !== 'new' ? editing : undefined
  const [f, setF] = useState({
    name: a?.name ?? '',
    type: a?.type ?? 'cash',
    branchId: a?.branch_id ?? '',
    gl: a?.gl_account ?? '',
    currency: a?.currency ?? 'UZS',
    isDefault: a?.is_default ?? false,
    negative: a?.allow_negative ?? false,
    active: a?.is_active ?? true,
  })
  const valid = f.name.trim() !== '' && f.gl.trim() !== ''
  return (
    <Modal open={editing !== null} onClose={onClose} title={a ? `Hisobni tahrirlash: ${a.name}` : 'Yangi hisob'} footer={<FormFooter formId="fin-account-form" onCancel={onClose} loading={save.isPending} disabled={!valid} />}>
      <form
        id="fin-account-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          save.mutate(
            // the users allowed to use the account are kept as they are (the form has no editor for them)
            { id: a?.id, body: { name: f.name.trim(), type: f.type, branch_id: f.branchId || null, gl_account: f.gl.trim(), currency: f.currency, is_default: f.isDefault, allow_negative: f.negative, is_active: f.active, user_ids: a?.user_ids ?? [] } },
            { onSuccess: onClose },
          )
        }}
      >
        <TextField label="Nomi" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Turi" value={f.type} onChange={(v) => setF({ ...f, type: v as FinAccount['type'] })} options={Object.entries(FIN_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
          <Select label="Valyuta" value={f.currency} onChange={(v) => setF({ ...f, currency: v })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
          <Select label="Filial" value={f.branchId} onChange={(v) => setF({ ...f, branchId: v })} options={[{ value: '', label: 'Kompaniya (filialsiz)' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
          <TextField label="Buxgalteriya hisobi (kod)" hint="Masalan 5010, 5110" value={f.gl} onChange={(e) => setF({ ...f, gl: e.target.value })} required />
        </div>
        <Checkbox label="Standart hisob" checked={f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} />
        <Checkbox label="Manfiy qoldiqqa ruxsat" checked={f.negative} onChange={(e) => setF({ ...f, negative: e.target.checked })} />
        <Checkbox label="Faol" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
      </form>
    </Modal>
  )
}
