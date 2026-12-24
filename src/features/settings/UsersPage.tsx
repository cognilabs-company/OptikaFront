import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { type User, useAllBranches, useRoles, useSaveUser, useUsers } from '@/api/settings'
import { IconEdit, IconPlus, IconUsers } from '@/components/icons'
import { Pager } from '@/components/Pager'
import { SecretField } from '@/components/SecretField'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { PhoneField } from '@/components/PhoneField'
import { Alert, Badge, Button, Checkbox, TextField } from '@/components/ui'
import { PASSWORD_MIN, passwordProblem } from '@/lib/password'
import { phoneError } from '@/lib/phone'
import { showInvalid, without } from '@/lib/formFeedback'
import { formatDateTime } from '@/lib/format'
import { usePaging, useSearchParam } from '@/lib/urlParams'

import { CheckList, FormModal, SectionBar } from './form'
import { fieldErrors, orNull } from './formUtils'
import { ListShell } from './ListShell'
import { ScrollArea } from '@/components/ScrollArea'

export function UsersPage() {
  const [text, q, setQ] = useSearchParam('q')
  const [offset, setOffset] = usePaging()
  const users = useUsers({ q, offset })
  const [target, setTarget] = useState<User | 'new' | null>(null)
  const page = users.data

  return (
    <div className="flex flex-col gap-4">
      <SectionBar
        title="Foydalanuvchilar"
        actions={
          <>
            <TextField label="Qidirish" type="search" className="sm:w-64" placeholder="Login yoki ism" value={text} onChange={(e) => setQ(e.target.value)} />
            <Button icon={<IconPlus size={16} />} onClick={() => setTarget('new')}>
              Yangi foydalanuvchi
            </Button>
          </>
        }
      />
      <ListShell
        query={users}
        isEmpty={page?.items.length === 0}
        empty={{ icon: <IconUsers size={22} />, title: 'Foydalanuvchi topilmadi', hint: q ? "Qidiruvni o'zgartirib ko'ring." : "Birinchi foydalanuvchini qo'shing." }}
      >
        <ScrollArea className={`${WRAP} ${users.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Login</th>
                <th className={TH}>F.I.Sh.</th>
                <th className={TH}>Rollar</th>
                <th className={TH}>Filiallar</th>
                <th className={TH}>Holat</th>
                <th className={TH}>Oxirgi kirish</th>
                <th className={`${TH} ${NUM}`}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {page?.items.map((u) => (
                <tr key={u.id} className={u.is_active ? '' : 'text-muted'}>
                  <td className={`${TD} font-medium`}>{u.login}</td>
                  <td className={TD}>{u.full_name}</td>
                  <td className={TD}>
                    <span className="flex flex-wrap gap-1">
                      {u.is_superuser && <Badge tone="coat">Superadmin</Badge>}
                      {(u.roles ?? []).map((r) => (
                        <Badge key={r.id}>{r.name}</Badge>
                      ))}
                    </span>
                  </td>
                  <td className={TD}>{u.is_superuser ? 'Hammasi' : ((u.branches ?? []).map((b) => b.name).join(', ') || '—')}</td>
                  <td className={TD}>
                    <Badge tone={u.is_active ? 'ok' : 'muted'}>{u.is_active ? 'Faol' : 'Nofaol'}</Badge>
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>{u.last_login ? formatDateTime(u.last_login) : '—'}</td>
                  <td className={`${TD} text-right`}>
                    <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setTarget(u)} aria-label={`${u.login}ni tahrirlash`}>
                      Tahrirlash
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </ListShell>
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      {target && <UserForm key={target === 'new' ? 'new' : target.id} user={target === 'new' ? null : target} onClose={() => setTarget(null)} />}
    </div>
  )
}

function UserForm({ user, onClose }: { user: User | null; onClose: () => void }) {
  const save = useSaveUser()
  const roles = useRoles()
  const branches = useAllBranches()
  const init = {
    login: user?.login ?? '',
    password: '',
    full_name: user?.full_name ?? '',
    phone: user?.phone ?? '',
    is_superuser: user?.is_superuser ?? false,
    is_active: user?.is_active ?? true,
    default_branch_id: user?.default_branch_id ?? '',
    role_ids: (user?.roles ?? []).map((r) => r.id),
    branch_ids: (user?.branches ?? []).map((b) => b.id),
  }
  const [v, setV] = useState(init)
  const [local, setLocal] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof init>(k: K, val: (typeof init)[K]) => {
    setV((p) => ({ ...p, [k]: val }))
    setLocal((x) => without(x, k))
  }
  const dirty = JSON.stringify(v) !== JSON.stringify(init)
  const fe = { ...fieldErrors(save.error), ...local }
  const branchOptions = (branches.data ?? []).filter((b) => b.is_active || v.branch_ids.includes(b.id))

  const submit = () => {
    const errs: Record<string, string> = {}
    if (!user && !v.login.trim()) errs.login = 'Login kiritilishi shart'
    if (!user && !v.password) errs.password = 'Parol kiritilishi shart'
    const badPassword = v.password ? passwordProblem(v.password) : null
    if (badPassword) errs.password = badPassword
    if (!v.full_name.trim()) errs.full_name = 'F.I.Sh. kiritilishi shart'
    const badPhone = phoneError(v.phone)
    if (badPhone) errs.phone = badPhone
    if (v.default_branch_id && v.branch_ids.length > 0 && !v.branch_ids.includes(v.default_branch_id))
      errs.default_branch_id = "Standart filial foydalanuvchi filiallari ichida bo'lsin"
    setLocal(errs)
    if (showInvalid(errs)) return
    const common = {
      full_name: v.full_name.trim(),
      phone: orNull(v.phone),
      is_superuser: v.is_superuser,
      default_branch_id: v.default_branch_id || null,
      role_ids: v.role_ids,
      branch_ids: v.branch_ids,
    }
    save.mutate(
      user
        ? { id: user.id, body: { ...common, is_active: v.is_active, password: v.password || null } }
        : { body: { ...common, login: v.login.trim(), password: v.password } },
      { onSuccess: onClose },
    )
  }

  return (
    <FormModal
      title={user ? `Foydalanuvchi: ${user.login}` : 'Yangi foydalanuvchi'}
      size="lg"
      dirty={dirty}
      pending={save.isPending}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="Login" value={v.login} onChange={(e) => set('login', e.target.value)} error={fe.login} disabled={Boolean(user)} autoComplete="off" />
        <SecretField
          label={user ? 'Yangi parol' : 'Parol'}
          value={v.password}
          onChange={(e) => set('password', e.target.value)}
          error={fe.password}
          hint={user ? "Bo'sh qoldirsangiz, parol o'zgarmaydi" : `Kamida ${PASSWORD_MIN} ta belgi. Xodim keyin o'zi almashtira oladi`}
        />
        <TextField label="F.I.Sh." value={v.full_name} onChange={(e) => set('full_name', e.target.value)} error={fe.full_name} />
        <PhoneField label="Telefon" value={v.phone} onChange={(x) => set('phone', x)} error={fe.phone} />
      </div>
      {roles.isError ? (
        <Alert>{errorMessage(roles.error)}</Alert>
      ) : (
        <CheckList legend="Rollar" options={(roles.data ?? []).map((r) => ({ id: r.id, label: r.name }))} value={v.role_ids} onChange={(x) => set('role_ids', x)} />
      )}
      {branches.isError ? (
        <Alert>{errorMessage(branches.error)}</Alert>
      ) : (
        <CheckList
          legend="Filiallar"
          options={branchOptions.map((b) => ({ id: b.id, label: b.name }))}
          value={v.branch_ids}
          onChange={(x) => set('branch_ids', x)}
          hint="Foydalanuvchi faqat tanlangan filiallarni ko'radi. Superadmin hamma filialni ko'radi."
        />
      )}
      <Select
        label="Standart filial"
        value={v.default_branch_id}
        onChange={(x) => set('default_branch_id', x)}
        error={fe.default_branch_id}
        options={[{ value: '', label: 'Tanlanmagan' }, ...branchOptions.map((b) => ({ value: b.id, label: b.name }))]}
      />
      <div className="flex flex-col gap-2">
        <Checkbox label="Superadmin" hint="Barcha ruxsat va filiallarga ega" checked={v.is_superuser} onChange={(e) => set('is_superuser', e.target.checked)} />
        {user && <Checkbox label="Faol" hint="Nofaol foydalanuvchi tizimga kira olmaydi" checked={v.is_active} onChange={(e) => set('is_active', e.target.checked)} />}
      </div>
    </FormModal>
  )
}
