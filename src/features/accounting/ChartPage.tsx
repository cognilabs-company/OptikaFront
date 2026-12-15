import { useState } from 'react'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { type GlAccount, useGlAccounts, useSaveGlAccount } from '@/api/accounting'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconBook, IconEdit, IconPlus } from '@/components/icons'
import { TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { hasPerm } from '@/lib/permissions'

import { ErrorAlert, FormFooter } from './common'
import { ACCOUNT_TYPE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function ChartPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'accounting.manage')
  const accounts = useGlAccounts()
  const [editing, setEditing] = useState<GlAccount | 'new' | null>(null)
  const list = accounts.data ?? []
  const code = (id: string | null | undefined) => list.find((a) => a.id === id)?.code ?? '—'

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
      {accounts.isPending && <SkeletonRows rows={8} />}
      {accounts.data && list.length === 0 && <EmptyState icon={<IconBook size={22} />} title="Hisob yo'q" hint="Hisoblar rejasi bo'sh." />}
      {list.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Kod</th>
                <th className={TH}>Nomi</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Ota hisob</th>
                <th className={TH}>Holat</th>
                {canManage && <th className={TH}><span className="sr-only">Amallar</span></th>}
              </tr>
            </thead>
            <tbody>
              {[...list].sort((a, b) => a.code.localeCompare(b.code)).map((a) => (
                <tr key={a.id}>
                  <td className={`${TD} font-medium tabular-nums`}>{a.code}</td>
                  <td className={TD}>{a.name}</td>
                  <td className={TD}>{ACCOUNT_TYPE_LABEL[a.type]}</td>
                  <td className={`${TD} tabular-nums`}>{code(a.parent_id)}</td>
                  <td className={TD}>
                    <Badge tone={a.is_active ? 'ok' : 'muted'}>{a.is_active ? 'Faol' : 'Nofaol'}</Badge>
                  </td>
                  {canManage && (
                    <td className={`${TD} text-right`}>
                      <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(a)} aria-label={`${a.code} hisobini tahrirlash`}>
                        Tahrirlash
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      <AccountModal key={editing === 'new' ? 'new' : (editing?.id ?? 'none')} editing={editing} accounts={list} onClose={() => setEditing(null)} />
    </div>
  )
}

function AccountModal({ editing, accounts, onClose }: { editing: GlAccount | 'new' | null; accounts: GlAccount[]; onClose: () => void }) {
  const save = useSaveGlAccount()
  const a = editing && editing !== 'new' ? editing : undefined
  const [code, setCode] = useState(a?.code ?? '')
  const [name, setName] = useState(a?.name ?? '')
  const [type, setType] = useState<GlAccount['type']>(a?.type ?? 'asset')
  const [parent, setParent] = useState(a?.parent_id ?? '')
  const [active, setActive] = useState(a?.is_active ?? true)
  const valid = code.trim() !== '' && name.trim() !== ''
  return (
    <Modal open={editing !== null} onClose={onClose} title={a ? `Hisobni tahrirlash: ${a.code}` : 'Yangi hisob'} footer={<FormFooter formId="gl-form" onCancel={onClose} loading={save.isPending} disabled={!valid} />}>
      <form
        id="gl-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) save.mutate({ id: a?.id, body: { code: code.trim(), name: name.trim(), type, parent_id: parent || null, is_active: active } }, { onSuccess: onClose })
        }}
      >
        <TextField label="Kod" value={code} onChange={(e) => setCode(e.target.value)} required />
        <TextField label="Nomi" value={name} onChange={(e) => setName(e.target.value)} required />
        <Select label="Turi" value={type} onChange={(v) => setType(v as GlAccount['type'])} options={Object.entries(ACCOUNT_TYPE_LABEL).map(([value, label]) => ({ value, label }))} />
        <Select label="Ota hisob" value={parent} onChange={setParent} options={[{ value: '', label: "Yo'q" }, ...accounts.filter((x) => x.id !== a?.id).map((x) => ({ value: x.id, label: `${x.code} ${x.name}` }))]} />
        <Checkbox label="Faol" checked={active} onChange={(e) => setActive(e.target.checked)} />
        <ErrorAlert error={save.error} />
      </form>
    </Modal>
  )
}
