import { useState } from 'react'

import { type Method, useMethodRows, useSaveMethod } from '@/api/settings'
import { IconCoins, IconEdit, IconPlus } from '@/components/icons'
import { Select } from '@/components/Select'
import { TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Checkbox, TextField } from '@/components/ui'

import { FormModal, SectionBar } from './form'
import { fieldErrors } from './formUtils'
import { ListShell } from './ListShell'
import { METHOD_TYPE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'
import { showInvalid, without } from '@/lib/formFeedback'

export function MethodsPage() {
  const list = useMethodRows()
  const [target, setTarget] = useState<Method | 'new' | null>(null)
  const rows = list.data ?? []
  return (
    <div className="flex flex-col gap-4">
      <SectionBar
        title="To'lov usullari"
        hint="Kassada qabul qilinadigan to'lov turlari va ularning buxgalteriya hisobi."
        actions={
          <Button icon={<IconPlus size={16} />} onClick={() => setTarget('new')}>
            Yangi usul
          </Button>
        }
      />
      <ListShell query={list} isEmpty={rows.length === 0} empty={{ icon: <IconCoins size={22} />, title: "To'lov usuli yo'q", hint: "Birinchi usulni qo'shing." }}>
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Nomi</th>
                <th className={TH}>Turi</th>
                <th className={TH}>Buxgalteriya hisobi</th>
                <th className={TH}>Holat</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className={m.is_active ? '' : 'text-muted'}>
                  <td className={`${TD} font-medium`}>{m.name}</td>
                  <td className={TD}>{METHOD_TYPE_LABEL[m.type] ?? m.type}</td>
                  <td className={TD}>{m.gl_account}</td>
                  <td className={TD}>
                    <Badge tone={m.is_active ? 'ok' : 'muted'}>{m.is_active ? 'Faol' : 'Nofaol'}</Badge>
                  </td>
                  <td className={`${TD} text-right`}>
                    <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setTarget(m)} aria-label={`${m.name} usulini tahrirlash`}>
                      Tahrirlash
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </ListShell>
      {target && <MethodForm key={target === 'new' ? 'new' : target.id} method={target === 'new' ? null : target} onClose={() => setTarget(null)} />}
    </div>
  )
}

function MethodForm({ method, onClose }: { method: Method | null; onClose: () => void }) {
  const save = useSaveMethod()
  const init = { name: method?.name ?? '', type: method?.type ?? 'cash', gl_account: method?.gl_account ?? '', is_active: method?.is_active ?? true }
  const [v, setV] = useState(init)
  const [local, setLocal] = useState<Record<string, string>>({})
  const set = (k: keyof typeof v, value: string) => {
    setV({ ...v, [k]: value })
    setLocal((x) => without(x, k))
  }
  const dirty = JSON.stringify(v) !== JSON.stringify(init)
  const fe = { ...fieldErrors(save.error), ...local }
  const submit = () => {
    const errs: Record<string, string> = {}
    if (!v.name.trim()) errs.name = 'Nomi kiritilishi shart'
    if (!v.gl_account.trim()) errs.gl_account = 'Hisob kodini kiriting'
    setLocal(errs)
    if (showInvalid(errs)) return
    save.mutate({ id: method?.id, body: { ...v, name: v.name.trim(), gl_account: v.gl_account.trim() } }, { onSuccess: onClose })
  }
  return (
    <FormModal title={method ? `Usul: ${method.name}` : "Yangi to'lov usuli"} size="sm" dirty={dirty} pending={save.isPending} onSubmit={submit} onClose={onClose}>
      <TextField label="Nomi" value={v.name} onChange={(e) => set('name', e.target.value)} error={fe.name} />
      <Select label="Turi" value={v.type} onChange={(x) => setV({ ...v, type: x as typeof v.type })} options={Object.entries(METHOD_TYPE_LABEL).map(([k, l]) => ({ value: k, label: l }))} />
      <TextField label="Buxgalteriya hisobi (kod)" value={v.gl_account} onChange={(e) => set('gl_account', e.target.value)} error={fe.gl_account} hint="Hisoblar rejasidagi hisob kodi, masalan 5010" />
      <Checkbox label="Faol" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />
    </FormModal>
  )
}
