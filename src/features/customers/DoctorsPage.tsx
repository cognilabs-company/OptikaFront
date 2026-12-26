import { useState } from 'react'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { type DoctorRow, useDoctorList, useSaveDoctor } from '@/api/customers'
import { errorMessage } from '@/api/errors'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconEdit, IconPlus, IconSearch, IconUser } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import {
  Badge,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorState,
  FIELD,
  LABEL,
  SkeletonRows,
  TextAreaField,
  TextField,
} from '@/components/ui'
import { PhoneField } from '@/components/PhoneField'
import { type FieldErrors, showInvalid, without } from '@/lib/formFeedback'
import { formatPhone, phoneError } from '@/lib/phone'
import { hasPerm } from '@/lib/permissions'
import { usePageBranches, useShownLabel } from '@/lib/currentBranch'
import { confirmDiscard } from '@/lib/unsaved'
import { useChoiceParam, useSearchParam, useSetParams } from '@/lib/urlParams'
import { Link, useSearchParams } from 'react-router-dom'

import { formFail, orNull } from './formErrors'
import { ScrollArea } from '@/components/ScrollArea'

type ActiveFilter = 'yes' | 'no' | 'all'

export function DoctorsPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'doctor.manage')
  const canReadCommission = hasPerm(me, 'commission.read')
  const branchesQuery = useBranches()
  const branches = branchesQuery.data ?? []
  const [text, q, setQ] = useSearchParam('q')
  const [params] = useSearchParams()
  const setParams = useSetParams()
  const branchId = branches.some((b) => b.id === params.get('branch')) ? (params.get('branch') ?? '') : ''
  const branchIds = usePageBranches(branchId)
  const shownLabel = useShownLabel()
  const [active, setActive] = useChoiceParam<ActiveFilter>('active', ['yes', 'no', 'all'], 'yes')
  const list = useDoctorList({ q, active: active === 'all' ? null : active === 'yes', branchIds })
  const [editing, setEditing] = useState<DoctorRow | 'new' | null>(null)
  const branchName = (id: string) => branches.find((b) => b.id === id)?.name

  return (
    <div className="flex flex-col gap-4">
      <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <div className="flex w-full min-w-56 flex-col gap-1.5 sm:w-72">
          <label htmlFor="doctor-q" className={LABEL}>
            Qidiruv
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id="doctor-q"
              type="search"
              value={text}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ism yoki telefon"
              className={`${FIELD} pl-9`}
              autoComplete="off"
            />
          </div>
        </div>
        <Select
          label="Filial"
          className="w-full sm:w-48"
          value={branchId}
          onChange={(v) => setParams({ branch: v })}
          options={[
            { value: '', label: shownLabel },
            ...branches.map((b) => ({ value: b.id, label: b.name })),
          ]}
        />
        <Select
          label="Holat"
          className="w-full sm:w-44"
          value={active}
          onChange={(v) => setActive(v as ActiveFilter)}
          options={[
            { value: 'yes', label: 'Faol' },
            { value: 'no', label: 'Nofaol' },
            { value: 'all', label: 'Hammasi' },
          ]}
        />
        {canManage && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => setEditing('new')}>
            Yangi shifokor
          </Button>
        )}
      </Card>

      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {list.data && list.data.length === 0 && (
        <EmptyState
          icon={<IconUser size={22} />}
          title="Shifokor topilmadi"
          hint="Mijozni yo'naltiradigan tashqi shifokorlar shu yerda ko'rinadi."
        />
      )}
      {list.data && list.data.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>F.I.Sh.</th>
                <th className={TH}>Klinika</th>
                <th className={TH}>Telefon</th>
                <th className={TH}>Filiallar</th>
                <th className={TH}>Holat</th>
                {canManage && (
                  <th className={`${TH} ${NUM}`}>
                    <span className="sr-only">Amallar</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {list.data.map((d) => {
                const knownBranches = d.branch_ids
                  .map((id) => ({ id, name: branchName(id) }))
                  .filter((b): b is { id: string; name: string } => Boolean(b.name))
                const hiddenBranches = d.branch_ids.length - knownBranches.length
                return (
                <tr key={d.id}>
                  <td className={`${TD} font-medium`}>
                    {canReadCommission ? (
                      <Link to={`/doctors/${d.id}`} className="text-coat hover:underline">
                        {d.full_name}
                      </Link>
                    ) : (
                      d.full_name
                    )}
                  </td>
                  <td className={TD}>{d.clinic ?? '—'}</td>
                  <td className={`${TD} whitespace-nowrap`}>
                    {d.phone ? <a href={`tel:${d.phone}`}>{formatPhone(d.phone)}</a> : '—'}
                  </td>
                  <td className={TD}>
                    {d.branch_ids.length === 0 ? (
                      <Badge tone="muted">Hamma filialda</Badge>
                    ) : branchesQuery.isPending ? (
                      <span className="text-muted">…</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {knownBranches.map((b) => (
                          <Badge key={b.id} tone="neutral">
                            {b.name}
                          </Badge>
                        ))}
                        {hiddenBranches > 0 && (
                          <Badge tone="muted">+{hiddenBranches} filial</Badge>
                        )}
                      </div>
                    )}
                  </td>
                  <td className={TD}>{d.is_active ? <Badge tone="ok">Faol</Badge> : <Badge tone="muted">Nofaol</Badge>}</td>
                  {canManage && (
                    <td className={`${TD} text-right`}>
                      <Button variant="secondary" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(d)}>
                        Tahrirlash
                      </Button>
                    </td>
                  )}
                </tr>
                )
              })}
            </tbody>
          </table>
        </ScrollArea>
      )}

      {canManage && editing && (
        <DoctorModal key={editing === 'new' ? 'new' : editing.id} doctor={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

function DoctorModal({ doctor, onClose }: { doctor: DoctorRow | null; onClose: () => void }) {
  const branches = useBranches().data ?? []
  const save = useSaveDoctor()
  const [draft, setDraft] = useState({
    full_name: doctor?.full_name ?? '',
    phone: doctor?.phone ?? '',
    clinic: doctor?.clinic ?? '',
    note: doctor?.note ?? '',
    is_active: doctor?.is_active ?? true,
    branch_ids: doctor?.branch_ids ?? ([] as string[]),
  })
  const [dirty, setDirty] = useState(false)
  const [local, setLocal] = useState<FieldErrors>({})
  const fail = formFail(save.error)
  const set = <K extends keyof typeof draft>(k: K, v: (typeof draft)[K]) => {
    setDraft((d) => ({ ...d, [k]: v }))
    setLocal((x) => without(x, k))
    setDirty(true)
  }
  const close = async () => {
    if (dirty && !(await confirmDiscard())) return
    onClose()
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const errs: FieldErrors = {}
    if (!draft.full_name.trim()) errs.full_name = 'F.I.Sh.ni kiriting'
    const badPhone = phoneError(draft.phone)
    if (badPhone) errs.phone = badPhone
    setLocal(errs)
    if (showInvalid(errs)) return
    save.mutate(
      {
        id: doctor?.id ?? null,
        body: {
          full_name: draft.full_name.trim(),
          phone: orNull(draft.phone),
          clinic: orNull(draft.clinic),
          note: orNull(draft.note),
          is_active: draft.is_active,
          branch_ids: draft.branch_ids,
        },
      },
      { onSuccess: onClose },
    )
  }

  return (
    <Modal open onClose={() => void close()} title={doctor ? 'Shifokorni tahrirlash' : 'Yangi shifokor'}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField label="F.I.Sh." value={draft.full_name} onChange={(e) => set('full_name', e.target.value)} error={local.full_name ?? fail?.fields.full_name} required />
        <PhoneField label="Telefon" value={draft.phone} onChange={(v) => set('phone', v)} error={local.phone ?? fail?.fields.phone} />
        <TextField label="Klinika" value={draft.clinic} onChange={(e) => set('clinic', e.target.value)} />
        <fieldset className="flex flex-col gap-2">
          <legend className={LABEL}>Qaysi filiallarda ishlaydi</legend>
          {branches.map((b) => (
            <Checkbox
              key={b.id}
              label={b.name}
              checked={draft.branch_ids.includes(b.id)}
              onChange={(e) =>
                set('branch_ids', e.target.checked ? [...draft.branch_ids, b.id] : draft.branch_ids.filter((x) => x !== b.id))
              }
            />
          ))}
          <p className="text-xs text-muted">Hech biri tanlanmasa, shifokor hamma filialda ko'rinadi.</p>
        </fieldset>
        <TextAreaField label="Izoh" value={draft.note} onChange={(e) => set('note', e.target.value)} />
        <Checkbox label="Faol" hint="Nofaol shifokorni kassada tanlab bo'lmaydi" checked={draft.is_active} onChange={(e) => set('is_active', e.target.checked)} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => void close()}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={save.isPending}>
            Saqlash
          </Button>
        </div>
      </form>
    </Modal>
  )
}
