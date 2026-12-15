import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { type TxCategory, useSaveTxCategory, useTxCategories } from '@/api/treasury'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconEdit, IconPlus, IconTag } from '@/components/icons'
import { TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { ErrorAlert, FormFooter } from '@/features/accounting/common'
import { PARTNER_TYPE_LABEL } from '@/features/accounting/labels'

import { FLOW_LABEL, FLOW_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

export function CategoriesPage() {
  const cats = useTxCategories()
  const [editing, setEditing] = useState<TxCategory | 'new' | null>(null)
  const data = cats.data ?? []
  const name = (id: string | null) => data.find((c) => c.id === id)?.name ?? '—'
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button icon={<IconPlus size={16} />} onClick={() => setEditing('new')}>
          Yangi toifa
        </Button>
      </div>
      {cats.isError && <ErrorState message={errorMessage(cats.error)} onRetry={() => void cats.refetch()} />}
      {cats.isPending && <SkeletonRows />}
      {cats.data && data.length === 0 && <EmptyState icon={<IconTag size={22} />} title="Toifa yo'q" hint="Daromad va xarajat toifalari shu yerda." />}
      {data.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Nomi</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Hisob</th>
                <th className={TH}>Hamkor</th>
                <th className={TH}>Ota toifa</th>
                <th className={TH}>Holat</th>
                <th className={TH}><span className="sr-only">Amallar</span></th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.id}>
                  <td className={`${TD} font-medium`}>{c.name}</td>
                  <td className={TD}><Badge tone={FLOW_TONE[c.type]}>{FLOW_LABEL[c.type]}</Badge></td>
                  <td className={`${TD} tabular-nums`}>{c.gl_account}</td>
                  <td className={TD}>{c.partner_type ? (PARTNER_TYPE_LABEL[c.partner_type] ?? c.partner_type) : '—'}</td>
                  <td className={TD}>{name(c.parent_id)}</td>
                  <td className={TD}><Badge tone={c.is_active ? 'ok' : 'muted'}>{c.is_active ? 'Faol' : 'Nofaol'}</Badge></td>
                  <td className={`${TD} text-right`}>
                    <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(c)} aria-label={`${c.name} toifasini tahrirlash`}>
                      Tahrirlash
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      <CategoryModal key={editing === 'new' ? 'new' : (editing?.id ?? 'none')} editing={editing} all={data} onClose={() => setEditing(null)} />
    </div>
  )
}

function CategoryModal({ editing, all, onClose }: { editing: TxCategory | 'new' | null; all: TxCategory[]; onClose: () => void }) {
  const save = useSaveTxCategory()
  const c = editing && editing !== 'new' ? editing : undefined
  const [f, setF] = useState({
    name: c?.name ?? '',
    type: c?.type ?? 'expense',
    gl: c?.gl_account ?? '',
    partner: c?.partner_type ?? '',
    parent: c?.parent_id ?? '',
    icon: c?.icon ?? '',
    active: c?.is_active ?? true,
  })
  const valid = f.name.trim() !== '' && f.gl.trim() !== ''
  return (
    <Modal open={editing !== null} onClose={onClose} title={c ? `Toifani tahrirlash: ${c.name}` : 'Yangi toifa'} footer={<FormFooter formId="cat-form" onCancel={onClose} loading={save.isPending} disabled={!valid} />}>
      <form
        id="cat-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) save.mutate({ id: c?.id, body: { name: f.name.trim(), type: f.type, gl_account: f.gl.trim(), partner_type: f.partner || null, parent_id: f.parent || null, icon: f.icon.trim() || null, is_active: f.active, user_ids: c?.user_ids ?? [] } }, { onSuccess: onClose })
        }}
      >
        <TextField label="Nomi" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Turi" value={f.type} onChange={(v) => setF({ ...f, type: v as TxCategory['type'] })} options={Object.entries(FLOW_LABEL).map(([value, label]) => ({ value, label }))} />
          <TextField label="Buxgalteriya hisobi (kod)" value={f.gl} onChange={(e) => setF({ ...f, gl: e.target.value })} required />
          <Select label="Hamkor majburiy" value={f.partner} onChange={(v) => setF({ ...f, partner: v })} options={[{ value: '', label: "Talab qilinmaydi" }, ...Object.entries(PARTNER_TYPE_LABEL).map(([value, label]) => ({ value, label }))]} />
          <Select label="Ota toifa" value={f.parent} onChange={(v) => setF({ ...f, parent: v })} options={[{ value: '', label: "Yo'q" }, ...all.filter((x) => x.id !== c?.id).map((x) => ({ value: x.id, label: x.name }))]} />
        </div>
        <TextField label="Belgi (emoji)" value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} />
        <Checkbox label="Faol" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />
        <ErrorAlert error={save.error} />
      </form>
    </Modal>
  )
}
