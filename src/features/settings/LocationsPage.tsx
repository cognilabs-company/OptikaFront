import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { type Location, useAllBranches, useCreateLocation, useLocationRows } from '@/api/settings'
import { IconBox, IconPlus } from '@/components/icons'
import { Select } from '@/components/Select'
import { TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, EmptyState, TextField } from '@/components/ui'
import { useSetParams } from '@/lib/urlParams'

import { FormModal, SectionBar } from './form'
import { fieldErrors } from './formUtils'
import { ListShell } from './ListShell'
import { LOCATION_USAGE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'
import { showInvalid, without } from '@/lib/formFeedback'

export function LocationsPage() {
  const branches = useAllBranches()
  const [params] = useSearchParams()
  const setParams = useSetParams()
  const list = branches.data ?? []
  const branchId = list.find((b) => b.id === params.get('branch'))?.id ?? list[0]?.id ?? ''
  const locations = useLocationRows(branchId, Boolean(branchId))
  const [creating, setCreating] = useState(false)
  const branch = list.find((b) => b.id === branchId)
  const rows = locations.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <SectionBar
        title="Lokatsiyalar"
        hint="Filial omboridagi joylar: javon, vitrina, brak va hokazo."
        actions={
          <>
            <Select label="Filial" className="w-full sm:w-56" value={branchId} onChange={(v) => setParams({ branch: v })} options={list.map((b) => ({ value: b.id, label: b.name }))} />
            <Button icon={<IconPlus size={16} />} disabled={!branch} onClick={() => setCreating(true)}>
              Yangi lokatsiya
            </Button>
          </>
        }
      />
      {branches.isSuccess && list.length === 0 ? (
        <EmptyState icon={<IconBox size={22} />} title="Filial yo'q" hint="Avval filial yarating." />
      ) : (
        <ListShell query={locations} isEmpty={rows.length === 0} empty={{ icon: <IconBox size={22} />, title: "Lokatsiya yo'q", hint: "Bu filialda hali lokatsiya yo'q." }}>
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>To'liq nomi</th>
                  <th className={TH}>Turi</th>
                  <th className={TH}>Kod</th>
                  <th className={TH}>Holat</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id} className={l.is_active ? '' : 'text-muted'}>
                    <td className={`${TD} font-medium`}>{l.full_name}</td>
                    <td className={TD}>{LOCATION_USAGE_LABEL[l.usage] ?? l.usage}</td>
                    <td className={TD}>{l.code ?? '—'}</td>
                    <td className={TD}>
                      <Badge tone={l.is_active ? 'ok' : 'muted'}>{l.is_active ? 'Faol' : 'Nofaol'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </ListShell>
      )}
      {creating && branch && <LocationForm branchName={branch.name} warehouses={branch.warehouses ?? []} locations={rows} onClose={() => setCreating(false)} />}
    </div>
  )
}

function LocationForm({
  branchName,
  warehouses,
  locations,
  onClose,
}: {
  branchName: string
  warehouses: { id: string; name: string }[]
  locations: Location[]
  onClose: () => void
}) {
  const save = useCreateLocation()
  const init = { warehouse_id: warehouses[0]?.id ?? '', parent_id: '', name: '', usage: 'internal' as Location['usage'] }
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
    if (!v.warehouse_id) errs.warehouse_id = 'Ombor tanlang'
    setLocal(errs)
    if (showInvalid(errs)) return
    save.mutate({ warehouse_id: v.warehouse_id, parent_id: v.parent_id || null, name: v.name.trim(), usage: v.usage }, { onSuccess: onClose })
  }
  return (
    <FormModal title={`Yangi lokatsiya: ${branchName}`} size="sm" dirty={dirty} pending={save.isPending} onSubmit={submit} onClose={onClose}>
      <Select label="Ombor" value={v.warehouse_id} onChange={(x) => set('warehouse_id', x)} error={fe.warehouse_id} options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
      <Select label="Ichida (ota lokatsiya)" value={v.parent_id} onChange={(x) => setV({ ...v, parent_id: x })} options={[{ value: '', label: 'Yo‘q (ombor ildizi)' }, ...locations.map((l) => ({ value: l.id, label: l.full_name }))]} />
      <TextField label="Nomi" value={v.name} onChange={(e) => set('name', e.target.value)} error={fe.name} />
      <Select label="Turi" value={v.usage} onChange={(x) => setV({ ...v, usage: x as Location['usage'] })} options={Object.entries(LOCATION_USAGE_LABEL).map(([k, l]) => ({ value: k, label: l }))} />
    </FormModal>
  )
}
