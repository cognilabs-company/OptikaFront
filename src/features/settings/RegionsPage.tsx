import { useState } from 'react'

import { type District, useCreateRegion, useDistrictRows, useRegionRows, useSaveDistrict } from '@/api/settings'
import { IconBuilding, IconEdit, IconPlus } from '@/components/icons'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, Checkbox, TextField } from '@/components/ui'

import { FormModal, SectionBar } from './form'
import { fieldErrors } from './formUtils'
import { ListShell } from './ListShell'
import { ScrollArea } from '@/components/ScrollArea'
import { showInvalid, without } from '@/lib/formFeedback'

export function RegionsPage() {
  const regions = useRegionRows()
  const districts = useDistrictRows()
  const [newRegion, setNewRegion] = useState(false)
  const [district, setDistrict] = useState<District | 'new' | null>(null)
  const regionRows = regions.data ?? []
  const districtRows = districts.data ?? []
  const regionName = (id: string | null | undefined) => regionRows.find((r) => r.id === id)?.name ?? '—'

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section className="flex flex-col gap-3">
        <SectionBar
          title="Viloyatlar"
          actions={
            <Button icon={<IconPlus size={16} />} onClick={() => setNewRegion(true)}>
              Yangi viloyat
            </Button>
          }
        />
        <ListShell query={regions} isEmpty={regionRows.length === 0} empty={{ icon: <IconBuilding size={22} />, title: "Viloyat yo'q", hint: "Birinchi viloyatni qo'shing." }}>
          <ScrollArea className={WRAP}>
            <table className={`${TABLE} min-w-0`}>
              <thead>
                <tr>
                  <th className={TH}>Nomi</th>
                  <th className={`${TH} ${NUM}`}>Tumanlar</th>
                </tr>
              </thead>
              <tbody>
                {regionRows.map((r) => (
                  <tr key={r.id}>
                    <td className={`${TD} font-medium`}>{r.name}</td>
                    <td className={`${TD} ${NUM}`}>{districtRows.filter((d) => d.region_id === r.id).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </ListShell>
      </section>
      <section className="flex flex-col gap-3">
        <SectionBar
          title="Tumanlar"
          actions={
            <Button icon={<IconPlus size={16} />} disabled={regionRows.length === 0} onClick={() => setDistrict('new')}>
              Yangi tuman
            </Button>
          }
        />
        <ListShell query={districts} isEmpty={districtRows.length === 0} empty={{ icon: <IconBuilding size={22} />, title: "Tuman yo'q", hint: "Viloyat yaratib, unga tuman qo'shing." }}>
          <ScrollArea className={WRAP}>
            <table className={`${TABLE} min-w-0`}>
              <thead>
                <tr>
                  <th className={TH}>Nomi</th>
                  <th className={TH}>Viloyat</th>
                  <th className={`${TH} ${NUM}`}>Tartib</th>
                  <th className={TH}>Holat</th>
                  <th className={TH}>
                    <span className="sr-only">Amallar</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {districtRows.map((d) => (
                  <tr key={d.id} className={d.is_active ? '' : 'text-muted'}>
                    <td className={`${TD} font-medium`}>{d.name}</td>
                    <td className={TD}>{regionName(d.region_id)}</td>
                    <td className={`${TD} ${NUM}`}>{d.sort}</td>
                    <td className={TD}>
                      <Badge tone={d.is_active ? 'ok' : 'muted'}>{d.is_active ? 'Faol' : 'Nofaol'}</Badge>
                    </td>
                    <td className={`${TD} text-right`}>
                      <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setDistrict(d)} aria-label={`${d.name} tumanini tahrirlash`}>
                        Tahrirlash
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </ListShell>
      </section>
      {newRegion && <RegionForm onClose={() => setNewRegion(false)} />}
      {district && (
        <DistrictForm
          key={district === 'new' ? 'new' : district.id}
          district={district === 'new' ? null : district}
          regions={regionRows}
          onClose={() => setDistrict(null)}
        />
      )}
    </div>
  )
}

function RegionForm({ onClose }: { onClose: () => void }) {
  const save = useCreateRegion()
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const fe = fieldErrors(save.error)
  return (
    <FormModal
      title="Yangi viloyat"
      size="sm"
      dirty={name !== ''}
      pending={save.isPending}
      onSubmit={() => (name.trim() ? save.mutate({ name: name.trim() }, { onSuccess: onClose }) : setErr('Nomi kiritilishi shart'))}
      onClose={onClose}
    >
      <TextField label="Nomi" value={name} onChange={(e) => setName(e.target.value)} error={err || fe.name} />
    </FormModal>
  )
}

function DistrictForm({ district, regions, onClose }: { district: District | null; regions: { id: string; name: string }[]; onClose: () => void }) {
  const save = useSaveDistrict()
  const init = { region_id: district?.region_id ?? regions[0]?.id ?? '', name: district?.name ?? '', sort: String(district?.sort ?? 0), is_active: district?.is_active ?? true }
  const [v, setV] = useState(init)
  const [local, setLocal] = useState<Record<string, string>>({})
  const set = (k: keyof typeof v, value: string) => {
    setV({ ...v, [k]: value })
    setLocal((x) => without(x, k))
  }
  const fe = { ...fieldErrors(save.error), ...local }
  const submit = () => {
    const errs: Record<string, string> = {}
    if (!v.name.trim()) errs.name = 'Nomi kiritilishi shart'
    if (!/^\d{1,5}$/.test(v.sort)) errs.sort = 'Butun son kiriting'
    setLocal(errs)
    if (showInvalid(errs)) return
    save.mutate({ id: district?.id, body: { region_id: v.region_id || null, name: v.name.trim(), sort: Number(v.sort), is_active: v.is_active } }, { onSuccess: onClose })
  }
  return (
    <FormModal title={district ? `Tuman: ${district.name}` : 'Yangi tuman'} size="sm" dirty={JSON.stringify(v) !== JSON.stringify(init)} pending={save.isPending} onSubmit={submit} onClose={onClose}>
      <Select label="Viloyat" value={v.region_id} onChange={(x) => setV({ ...v, region_id: x })} options={regions.map((r) => ({ value: r.id, label: r.name }))} />
      <TextField label="Nomi" value={v.name} onChange={(e) => set('name', e.target.value)} error={fe.name} />
      <TextField label="Tartib raqami" value={v.sort} onChange={(e) => set('sort', e.target.value)} error={fe.sort} inputMode="numeric" />
      <Checkbox label="Faol" checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} />
    </FormModal>
  )
}
