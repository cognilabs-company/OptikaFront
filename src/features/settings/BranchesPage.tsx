import { useState } from 'react'

import { useMe } from '@/api/auth'
import { type Branch, useAllBranches, useSaveBranch } from '@/api/settings'
import { IconBuilding, IconEdit, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { PhoneField } from '@/components/PhoneField'
import { Badge, Button, Checkbox, TextField } from '@/components/ui'
import { CUSTOMER_BOT } from '@/lib/features'
import { showInvalid, without } from '@/lib/formFeedback'
import { formatPhone, phoneError } from '@/lib/phone'
import { hasPerm } from '@/lib/permissions'

import { FormModal, SectionBar } from './form'
import { decimalOrNull, fieldErrors, orNull } from './formUtils'
import { ListShell } from './ListShell'
import { ScrollArea } from '@/components/ScrollArea'

export function BranchesPage() {
  const q = useAllBranches()
  const [target, setTarget] = useState<Branch | 'new' | null>(null)
  const canManage = hasPerm(useMe().data, 'org.branch.manage')
  const rows = q.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <SectionBar
        title="Filiallar"
        hint="Yangi filial yaratilganda ombor, lokatsiya va 5 ta pul hisobi avtomatik ochiladi."
        actions={
          canManage && (
            <Button icon={<IconPlus size={16} />} onClick={() => setTarget('new')}>
              Yangi filial
            </Button>
          )
        }
      />
      <ListShell
        query={q}
        isEmpty={rows.length === 0}
        empty={{ icon: <IconBuilding size={22} />, title: "Filial yo'q", hint: "Birinchi filialni qo'shing." }}
      >
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Kod</th>
                <th className={TH}>Nomi</th>
                <th className={TH}>Telefon</th>
                <th className={TH}>Manzil</th>
                <th className={TH}>Ish vaqti</th>
                <th className={TH}>Belgilar</th>
                <th className={`${TH} ${NUM}`}>Ombor</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className={b.is_active ? '' : 'text-muted'}>
                  <td className={`${TD} font-medium`}>{b.code}</td>
                  <td className={TD}>{b.name}</td>
                  <td className={`${TD} whitespace-nowrap`}>{b.phone ? formatPhone(b.phone) : '—'}</td>
                  <td className={TD}>{b.address ?? '—'}</td>
                  <td className={TD}>{b.working_hours ?? '—'}</td>
                  <td className={TD}>
                    <span className="flex flex-wrap gap-1">
                      <Badge tone={b.is_active ? 'ok' : 'muted'}>{b.is_active ? 'Faol' : 'Nofaol'}</Badge>
                      {b.is_hub && <Badge tone="coat">Hub</Badge>}
                      {CUSTOMER_BOT && b.show_in_bot && <Badge>Botda</Badge>}
                    </span>
                  </td>
                  <td className={`${TD} ${NUM}`}>{b.warehouses?.length ?? 0}</td>
                  <td className={`${TD} text-right`}>
                    {canManage && (
                      <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setTarget(b)} aria-label={`${b.name}ni tahrirlash`}>
                        Tahrirlash
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </ListShell>
      {target && <BranchForm key={target === 'new' ? 'new' : target.id} branch={target === 'new' ? null : target} onClose={() => setTarget(null)} />}
    </div>
  )
}

function BranchForm({ branch, onClose }: { branch: Branch | null; onClose: () => void }) {
  const save = useSaveBranch()
  const init = {
    code: branch?.code ?? '',
    name: branch?.name ?? '',
    phone: branch?.phone ?? '',
    phone2: branch?.phone2 ?? '',
    address: branch?.address ?? '',
    lat: branch?.lat ?? '',
    lon: branch?.lon ?? '',
    working_hours: branch?.working_hours ?? '',
    is_hub: branch?.is_hub ?? false,
    show_in_bot: branch?.show_in_bot ?? true,
    is_active: branch?.is_active ?? true,
  }
  const [v, setV] = useState(init)
  const [local, setLocal] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof init>(k: K, val: (typeof init)[K]) => {
    setV((p) => ({ ...p, [k]: val }))
    setLocal((x) => without(x, k))
  }
  const dirty = JSON.stringify(v) !== JSON.stringify(init)
  const fe = { ...fieldErrors(save.error), ...local }

  const submit = () => {
    const errs: Record<string, string> = {}
    if (!branch && !v.code.trim()) errs.code = 'Kod kiritilishi shart'
    if (!v.name.trim()) errs.name = 'Nomi kiritilishi shart'
    const badPhone = phoneError(v.phone)
    if (badPhone) errs.phone = badPhone
    const badPhone2 = phoneError(v.phone2)
    if (badPhone2) errs.phone2 = badPhone2
    const lat = v.lat.trim() === '' ? null : decimalOrNull(v.lat)
    const lon = v.lon.trim() === '' ? null : decimalOrNull(v.lon)
    if (v.lat.trim() !== '' && lat === null) errs.lat = "Son kiriting (masalan 41.311081)"
    if (v.lon.trim() !== '' && lon === null) errs.lon = "Son kiriting (masalan 69.240562)"
    setLocal(errs)
    if (showInvalid(errs)) return
    const common = {
      name: v.name.trim(),
      phone: orNull(v.phone),
      phone2: orNull(v.phone2),
      address: orNull(v.address),
      lat,
      lon,
      working_hours: orNull(v.working_hours),
      is_hub: v.is_hub,
      show_in_bot: v.show_in_bot,
    }
    save.mutate(
      branch ? { id: branch.id, body: { ...common, is_active: v.is_active } } : { body: { ...common, code: v.code.trim() } },
      { onSuccess: onClose },
    )
  }

  return (
    <FormModal
      title={branch ? `Filial: ${branch.name}` : 'Yangi filial'}
      dirty={dirty}
      pending={save.isPending}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Kod" value={v.code} onChange={(e) => set('code', e.target.value)} error={fe.code} disabled={Boolean(branch)} hint={branch ? "Kod keyin o'zgartirilmaydi" : undefined} />
        <TextField label="Nomi" value={v.name} onChange={(e) => set('name', e.target.value)} error={fe.name} />
        <PhoneField label="Telefon" value={v.phone} onChange={(x) => set('phone', x)} error={fe.phone} />
        <PhoneField label="Qo'shimcha telefon" value={v.phone2} onChange={(x) => set('phone2', x)} error={fe.phone2} />
      </div>
      <TextField label="Manzil" value={v.address} onChange={(e) => set('address', e.target.value)} error={fe.address} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Kenglik (lat)" value={v.lat} onChange={(e) => set('lat', e.target.value)} error={fe.lat} inputMode="decimal" />
        <TextField label="Uzunlik (lon)" value={v.lon} onChange={(e) => set('lon', e.target.value)} error={fe.lon} inputMode="decimal" />
      </div>
      <TextField label="Ish vaqti" value={v.working_hours} onChange={(e) => set('working_hours', e.target.value)} error={fe.working_hours} hint="Masalan: 09:00–20:00, dushanba–yakshanba" />
      <div className="flex flex-col gap-2">
        <Checkbox label="Hub (markaziy filial)" checked={v.is_hub} onChange={(e) => set('is_hub', e.target.checked)} />
        {CUSTOMER_BOT && (
          <Checkbox label="Telegram botda ko'rsatilsin" checked={v.show_in_bot} onChange={(e) => set('show_in_bot', e.target.checked)} />
        )}
        {branch && <Checkbox label="Faol" checked={v.is_active} onChange={(e) => set('is_active', e.target.checked)} />}
      </div>
    </FormModal>
  )
}
