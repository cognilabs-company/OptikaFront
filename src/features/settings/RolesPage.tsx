import { useMemo, useState } from 'react'

import { errorMessage } from '@/api/errors'
import { type Role, usePermissions, useRoles, useSaveRole } from '@/api/settings'
import { IconEdit, IconPlus, IconUserSwitch } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Checkbox, ErrorState, SkeletonRows, TextField } from '@/components/ui'

import { FormModal, SectionBar } from './form'
import { fieldErrors } from './formUtils'
import { ListShell } from './ListShell'
import { PERMISSION_SECTION } from './labels'
import { ScrollArea } from '@/components/ScrollArea'
import { showInvalid, without } from '@/lib/formFeedback'

export function RolesPage() {
  const roles = useRoles()
  const [target, setTarget] = useState<Role | 'new' | null>(null)
  const rows = roles.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <SectionBar
        title="Rollar"
        hint="Rol — ruxsatlar to'plami. Foydalanuvchiga bir yoki bir nechta rol beriladi."
        actions={
          <Button icon={<IconPlus size={16} />} onClick={() => setTarget('new')}>
            Yangi rol
          </Button>
        }
      />
      <ListShell
        query={roles}
        isEmpty={rows.length === 0}
        empty={{ icon: <IconUserSwitch size={22} />, title: "Rol yo'q", hint: "Birinchi rolni yarating." }}
      >
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Kod</th>
                <th className={TH}>Nomi</th>
                <th className={`${TH} ${NUM}`}>Ruxsatlar</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className={`${TD} font-medium`}>{r.code}</td>
                  <td className={TD}>{r.name}</td>
                  <td className={`${TD} ${NUM}`}>
                    {(r.permissions ?? []).includes('*') ? <Badge tone="coat">Hammasi (*)</Badge> : (r.permissions ?? []).length}
                  </td>
                  <td className={`${TD} text-right`}>
                    <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setTarget(r)} aria-label={`${r.name} rolini tahrirlash`}>
                      Tahrirlash
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </ListShell>
      {target && <RoleForm key={target === 'new' ? 'new' : target.id} role={target === 'new' ? null : target} onClose={() => setTarget(null)} />}
    </div>
  )
}

function RoleForm({ role, onClose }: { role: Role | null; onClose: () => void }) {
  const save = useSaveRole()
  const perms = usePermissions()
  const [code, setCode] = useState(role?.code ?? '')
  const [name, setName] = useState(role?.name ?? '')
  const initial = useMemo(() => [...(role?.permissions ?? [])].sort(), [role])
  const [granted, setGranted] = useState<string[]>(initial)
  const [local, setLocal] = useState<Record<string, string>>({})
  const dirty = code !== (role?.code ?? '') || name !== (role?.name ?? '') || JSON.stringify([...granted].sort()) !== JSON.stringify(initial)
  const fe = { ...fieldErrors(save.error), ...local }

  // permissions grouped by the part before the first dot, in the backend's order
  const groups = useMemo(() => {
    const m = new Map<string, [string, string][]>()
    for (const [c, d] of Object.entries(perms.data ?? {})) {
      const prefix = c.split('.')[0] ?? c
      m.set(prefix, [...(m.get(prefix) ?? []), [c, d]])
    }
    return [...m.entries()]
  }, [perms.data])

  const all = granted.includes('*')
  const toggle = (c: string, on: boolean) => setGranted((g) => (on ? [...g, c] : g.filter((x) => x !== c)))
  const toggleSection = (prefix: string, on: boolean) =>
    setGranted((g) => {
      const rest = g.filter((x) => !x.startsWith(`${prefix}.`))
      return on ? [...rest, `${prefix}.*`] : rest
    })

  const submit = () => {
    const errs: Record<string, string> = {}
    if (!code.trim()) errs.code = 'Kod kiritilishi shart'
    if (!name.trim()) errs.name = 'Nomi kiritilishi shart'
    setLocal(errs)
    if (showInvalid(errs)) return
    save.mutate({ id: role?.id, body: { code: code.trim(), name: name.trim(), permissions: [...new Set(granted)] } }, { onSuccess: onClose })
  }

  return (
    <FormModal
      title={role ? `Rol: ${role.name}` : 'Yangi rol'}
      size="xl"
      dirty={dirty}
      pending={save.isPending}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Kod" value={code} onChange={(e) => { setCode(e.target.value); setLocal((x) => without(x, 'code')) }} error={fe.code} disabled={Boolean(role)} />
        <TextField label="Nomi" value={name} onChange={(e) => { setName(e.target.value); setLocal((x) => without(x, 'name')) }} error={fe.name} />
      </div>
      <Alert tone="info">
        «Bo'limning hammasi» (masalan <code>pos.*</code>) shu bo'limdagi hozirgi va keyin qo'shiladigan barcha ruxsatlarni beradi. «Barcha ruxsatlar»
        (<code>*</code>) — butun tizimga to'liq huquq.
      </Alert>
      <Checkbox label="Barcha ruxsatlar (*)" checked={all} onChange={(e) => setGranted(e.target.checked ? ['*'] : [])} />
      {perms.isError ? (
        <ErrorState message={errorMessage(perms.error)} onRetry={() => void perms.refetch()} />
      ) : perms.isPending ? (
        <SkeletonRows />
      ) : (
        <div className={`grid gap-3 lg:grid-cols-2 ${all ? 'opacity-50' : ''}`}>
          {groups.map(([prefix, items]) => {
            const wildcard = granted.includes(`${prefix}.*`)
            return (
              <fieldset key={prefix} disabled={all} className="flex flex-col gap-2 rounded-lg border border-line p-3">
                <legend className="px-1 text-sm font-semibold text-ink">{PERMISSION_SECTION[prefix] ?? prefix}</legend>
                <Checkbox label="Bo'limning hammasi" hint={`${prefix}.*`} checked={wildcard || all} onChange={(e) => toggleSection(prefix, e.target.checked)} />
                {items.map(([c, d]) => (
                  <Checkbox
                    key={c}
                    label={d}
                    hint={c}
                    className="pl-1"
                    checked={wildcard || all || granted.includes(c)}
                    disabled={wildcard || all}
                    onChange={(e) => toggle(c, e.target.checked)}
                  />
                ))}
              </fieldset>
            )
          })}
        </div>
      )}
    </FormModal>
  )
}
