import { useState } from 'react'

import { useMe } from '@/api/auth'
import {
  type AttributeFull,
  useAttributes,
  useBrands,
  useCreateBrand,
  useCreateUom,
  useUpdateBrand,
  useUpdateUom,
  useSaveAttribute,
  useUoms,
} from '@/api/catalog'
import { errorMessage } from '@/api/errors'
import { Modal } from '@/components/Modal'
import { IconEdit, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Card, CardHeader, Checkbox, EmptyState, ErrorState, SkeletonRows, TextField, DeleteButton } from '@/components/ui'
import { formFail } from '@/features/customers/formErrors'
import { hasPerm } from '@/lib/permissions'
import { confirmDiscard } from '@/lib/unsaved'
import { ScrollArea } from '@/components/ScrollArea'

/** Reference lists: brands, units and attributes with their values (managers click a brand or unit to rename it). */
export function RefsPage() {
  const me = useMe().data
  const canManage = hasPerm(me, 'catalog.manage')
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <BrandsCard canManage={canManage} />
        <UomsCard canManage={canManage} />
      </div>
      <AttributesCard canManage={canManage} />
    </div>
  )
}

function BrandsCard({ canManage }: { canManage: boolean }) {
  const brands = useBrands()
  const create = useCreateBrand()
  const update = useUpdateBrand()
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null)
  const [name, setName] = useState('')
  const fail = formFail(create.error)
  return (
    <Card aria-labelledby="brands-title">
      <CardHeader id="brands-title" title="Brendlar" />
      <div className="flex flex-col gap-3 p-4">
        {canManage && (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) create.mutate(name.trim(), { onSuccess: () => setName('') })
            }}
          >
            <div className="min-w-48 flex-1">
              <TextField label="Yangi brend" value={name} onChange={(e) => setName(e.target.value)} error={fail?.fields.name} />
            </div>
            <Button type="submit" icon={<IconPlus size={16} />} loading={create.isPending} disabled={!name.trim()}>
              Qo'shish
            </Button>
          </form>
        )}
        {create.error && !fail?.fields.name && <Alert>{errorMessage(create.error)}</Alert>}
        {brands.isError && <ErrorState message={errorMessage(brands.error)} onRetry={() => void brands.refetch()} />}
        {brands.isPending && <SkeletonRows rows={3} />}
        {brands.data && brands.data.length === 0 && <EmptyState compact title="Brend yo'q" hint="Birinchi brendni qo'shing." />}
        {brands.data && brands.data.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {[...brands.data]
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((b) => (
                <li key={b.id}>
                  {canManage ? (
                    <RefChip label={b.name} onClick={() => setEditing({ id: b.id, name: b.name })} />
                  ) : (
                    <Badge tone="neutral">{b.name}</Badge>
                  )}
                </li>
              ))}
          </ul>
        )}
      </div>
      {editing && (
        <RefEditModal
          title="Brendni tahrirlash"
          initial={{ name: editing.name }}
          pending={update.isPending}
          error={update.error}
          onClose={() => {
            update.reset()
            setEditing(null)
          }}
          onSave={(v) => update.mutate({ id: editing.id, name: v.name }, { onSuccess: () => setEditing(null) })}
        />
      )}
    </Card>
  )
}

function UomsCard({ canManage }: { canManage: boolean }) {
  const uoms = useUoms()
  const create = useCreateUom()
  const update = useUpdateUom()
  const [editing, setEditing] = useState<{ id: string; name: string; code: string } | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const fail = formFail(create.error)
  return (
    <Card aria-labelledby="uoms-title">
      <CardHeader id="uoms-title" title="O'lchov birliklari" />
      <div className="flex flex-col gap-3 p-4">
        {canManage && (
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim())
                create.mutate(
                  { name: name.trim(), uz_unit_code: code.trim() || null },
                  {
                    onSuccess: () => {
                      setName('')
                      setCode('')
                    },
                  },
                )
            }}
          >
            <div className="min-w-40 flex-1">
              <TextField label="Nomi" value={name} onChange={(e) => setName(e.target.value)} error={fail?.fields.name} />
            </div>
            <div className="w-36">
              <TextField label="Soliq kodi" value={code} onChange={(e) => setCode(e.target.value)} hint="Ixtiyoriy" />
            </div>
            <Button type="submit" icon={<IconPlus size={16} />} loading={create.isPending} disabled={!name.trim()}>
              Qo'shish
            </Button>
          </form>
        )}
        {create.error && !fail?.fields.name && <Alert>{errorMessage(create.error)}</Alert>}
        {uoms.isError && <ErrorState message={errorMessage(uoms.error)} onRetry={() => void uoms.refetch()} />}
        {uoms.isPending && <SkeletonRows rows={3} />}
        {uoms.data && uoms.data.length === 0 && <EmptyState compact title="Birlik yo'q" hint="Birinchi birlikni qo'shing." />}
        {uoms.data && uoms.data.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {uoms.data.map((u) => (
              <li key={u.id}>
                {canManage ? (
                  <RefChip
                    label={u.uz_unit_code ? `${u.name} (${u.uz_unit_code})` : u.name}
                    onClick={() => setEditing({ id: u.id, name: u.name, code: u.uz_unit_code ?? '' })}
                  />
                ) : (
                  <Badge tone="neutral">{u.uz_unit_code ? `${u.name} (${u.uz_unit_code})` : u.name}</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {editing && (
        <RefEditModal
          title="O'lchov birligini tahrirlash"
          initial={{ name: editing.name, code: editing.code }}
          withCode
          pending={update.isPending}
          error={update.error}
          onClose={() => {
            update.reset()
            setEditing(null)
          }}
          onSave={(v) =>
            update.mutate(
              { id: editing.id, body: { name: v.name, uz_unit_code: v.code.trim() || null } },
              { onSuccess: () => setEditing(null) },
            )
          }
        />
      )}
    </Card>
  )
}

/** A brand / unit name a manager can click to edit. */
function RefChip({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Tahrirlash"
      className="inline-flex items-center gap-1.5 rounded-sm bg-line-soft px-2 py-0.5 text-xs font-medium text-ink transition-colors hover:bg-coat-soft hover:text-coat-strong"
    >
      {label}
      <IconEdit size={12} className="text-muted" />
    </button>
  )
}

function RefEditModal({
  title,
  initial,
  withCode = false,
  pending,
  error,
  onClose,
  onSave,
}: {
  title: string
  initial: { name: string; code?: string }
  withCode?: boolean
  pending: boolean
  error: unknown
  onClose: () => void
  onSave: (v: { name: string; code: string }) => void
}) {
  const [name, setName] = useState(initial.name)
  const [code, setCode] = useState(initial.code ?? '')
  const fail = formFail(error)
  const valid = name.trim() !== ''
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button type="submit" form="ref-edit" loading={pending} disabled={!valid}>
            Saqlash
          </Button>
        </>
      }
    >
      <form
        id="ref-edit"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) onSave({ name: name.trim(), code })
        }}
      >
        <TextField label="Nomi" value={name} onChange={(e) => setName(e.target.value)} error={fail?.fields.name} />
        {withCode && <TextField label="Soliq kodi" value={code} onChange={(e) => setCode(e.target.value)} hint="Ixtiyoriy" />}
        {Boolean(error) && !fail?.fields.name && <Alert>{errorMessage(error)}</Alert>}
      </form>
    </Modal>
  )
}

function AttributesCard({ canManage }: { canManage: boolean }) {
  const attrs = useAttributes()
  const [editing, setEditing] = useState<AttributeFull | 'new' | null>(null)
  return (
    <Card aria-labelledby="attrs-title">
      <CardHeader
        id="attrs-title"
        title="Atributlar va qiymatlari"
        actions={
          canManage && (
            <Button size="sm" icon={<IconPlus size={14} />} onClick={() => setEditing('new')}>
              Yangi atribut
            </Button>
          )
        }
      />
      <div className="flex flex-col gap-3 p-4">
        {attrs.isError && <ErrorState message={errorMessage(attrs.error)} onRetry={() => void attrs.refetch()} />}
        {attrs.isPending && <SkeletonRows rows={3} />}
        {attrs.data && attrs.data.length === 0 && (
          <EmptyState compact title="Atribut yo'q" hint="Rang, o'lcham kabi atributlar mahsulot variantlarini yaratadi." />
        )}
        {attrs.data && attrs.data.length > 0 && (
          <ScrollArea className={WRAP}>
            <table className={TABLE}>
              <thead>
                <tr>
                  <th className={TH}>Atribut</th>
                  <th className={TH}>Variant yaratadimi</th>
                  <th className={TH}>Qiymatlar</th>
                  <th className={`${TH} ${NUM}`}>Tartib</th>
                  {canManage && (
                    <th className={TH}>
                      <span className="sr-only">Amallar</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {attrs.data.map((a) => (
                  <tr key={a.id}>
                    <td className={`${TD} font-medium`}>{a.name}</td>
                    <td className={TD}>{a.creates_variant ? 'Ha' : "Yo'q"}</td>
                    <td className={TD}>{a.values.map((v) => v.name).join(', ') || '—'}</td>
                    <td className={`${TD} ${NUM}`}>{a.sort}</td>
                    {canManage && (
                      <td className={`${TD} text-right`}>
                        <Button variant="secondary" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditing(a)}>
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
      </div>
      {editing && canManage && (
        <AttributeModal key={editing === 'new' ? 'new' : editing.id} attr={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
      )}
    </Card>
  )
}

function AttributeModal({ attr, onClose }: { attr: AttributeFull | null; onClose: () => void }) {
  const save = useSaveAttribute()
  const [name, setName] = useState(attr?.name ?? '')
  const [creates, setCreates] = useState(attr?.creates_variant ?? true)
  const [sort, setSort] = useState(String(attr?.sort ?? 0))
  const [values, setValues] = useState<{ name: string; sort: number; saved: boolean }[]>(
    (attr?.values ?? []).map((v) => ({ name: v.name, sort: v.sort, saved: true })),
  )
  const [newValue, setNewValue] = useState('')
  const [dirty, setDirty] = useState(false)
  const [local, setLocal] = useState<string | null>(null)
  const fail = formFail(save.error)
  const touch = () => setDirty(true)
  const addValue = () => {
    const n = newValue.trim()
    if (!n || values.some((v) => v.name.toLowerCase() === n.toLowerCase())) return
    setValues([...values, { name: n, sort: values.length, saved: false }])
    setNewValue('')
    touch()
  }
  const leave = async () => {
    if (dirty && !(await confirmDiscard())) return
    onClose()
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setLocal('Nomni kiriting')
    if (!/^-?\d{1,6}$/.test(sort.trim())) return setLocal("Tartib raqami butun son bo'lishi kerak")
    setLocal(null)
    save.mutate(
      {
        id: attr?.id ?? null,
        body: { name: name.trim(), creates_variant: creates, sort: Number(sort), values: values.map((v) => ({ name: v.name, sort: v.sort })) },
      },
      { onSuccess: onClose },
    )
  }
  return (
    <Modal open onClose={() => void leave()} title={attr ? 'Atributni tahrirlash' : 'Yangi atribut'}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <TextField
          label="Nom"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            touch()
          }}
          error={fail?.fields.name}
          required
        />
        <Checkbox
          label="Variant yaratadi"
          hint="Masalan, rang yoki o'lcham: har bir qiymat alohida variant bo'ladi"
          checked={creates}
          onChange={(e) => {
            setCreates(e.target.checked)
            touch()
          }}
        />
        <TextField
          label="Tartib raqami"
          inputMode="numeric"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value)
            touch()
          }}
        />
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-ink">Qiymatlar</legend>
          <ul className="flex flex-wrap gap-2">
            {values.map((v, i) => (
              <li key={v.name} className="inline-flex items-center gap-1 rounded-md bg-line-soft px-2 py-1 text-sm">
                {v.name}
                {!v.saved && (
                  <DeleteButton
                    aria-label={`${v.name} qiymatini olib tashlash`}
                    onClick={() => {
                      setValues(values.filter((_, j) => j !== i))
                      touch()
                    }} />
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">Saqlangan qiymatni o'chirib bo'lmaydi (mahsulotlarda ishlatilishi mumkin).</p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-40 flex-1">
              <TextField
                label="Yangi qiymat"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addValue()
                  }
                }}
              />
            </div>
            <Button variant="secondary" icon={<IconPlus size={16} />} onClick={addValue} disabled={!newValue.trim()}>
              Qo'shish
            </Button>
          </div>
        </fieldset>
        {(local || fail) && <Alert>{local ?? fail?.message}</Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => void leave()}>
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
