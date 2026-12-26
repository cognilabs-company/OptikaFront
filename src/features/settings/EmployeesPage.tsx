import { useState } from 'react'

import { useMe } from '@/api/auth'
import { type Employee, type Position, useAllBranches, useEmployees, useSaveEmployee, useUsers } from '@/api/settings'
import { AmountField } from '@/components/AmountInput'
import { IconEdit, IconPlus, IconSend, IconUsers } from '@/components/icons'
import { Pager } from '@/components/Pager'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { PhoneField } from '@/components/PhoneField'
import { Badge, Button, Checkbox, TextField } from '@/components/ui'
import { formatPhone, phoneError } from '@/lib/phone'
import { usePageBranches, useShownLabel } from '@/lib/currentBranch'
import { showInvalid, without } from '@/lib/formFeedback'
import { formatMoney, formatPercent } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, usePaging, useSearchParam, useSetParams } from '@/lib/urlParams'
import { useSearchParams } from 'react-router-dom'

import { FormModal, SectionBar } from './form'
import { decimalOrNull, fieldErrors, orNull } from './formUtils'
import { ListShell } from './ListShell'
import { POSITION_LABEL } from './labels'
import { BotBadge, EmployeeBotDialog } from './EmployeeBotDialog'
import { ScrollArea } from '@/components/ScrollArea'
import { toInputDecimal } from '@/lib/money'

const POSITIONS = Object.keys(POSITION_LABEL)
const ACTIVE = ['', 'true', 'false'] as const

export function EmployeesPage() {
  const branches = useAllBranches()
  const [params] = useSearchParams()
  const setParams = useSetParams()
  const branchId = params.get('branch') ?? ''
  const pageBranches = usePageBranches()
  const branchIds = branchId ? [branchId] : pageBranches // a closed branch can be chosen here too
  const shownLabel = useShownLabel()
  const [position, setPosition] = useChoiceParam<string>('position', POSITIONS, '')
  const [active, setActive] = useChoiceParam<'' | 'true' | 'false'>('active', ACTIVE, '')
  const [text, q, setQ] = useSearchParam('q')
  const [offset, setOffset] = usePaging()
  const [botFor, setBotFor] = useState<Employee | null>(null)
  // while the bot dialog is open: notice that the employee has used the code
  const list = useEmployees({ branchIds, position, active, q, offset }, true, botFor ? 5_000 : false)
  const [target, setTarget] = useState<Employee | 'new' | null>(null)
  const canManage = hasPerm(useMe().data, 'org.employee.manage')
  const page = list.data
  const branchName = (id: string) => branches.data?.find((b) => b.id === id)?.name ?? '—'

  return (
    <div className="flex flex-col gap-4">
      <SectionBar
        title="Xodimlar"
        hint="PIN — kassada tez kirish uchun kod (4–8 raqam)."
        actions={
          canManage && (
            <Button icon={<IconPlus size={16} />} onClick={() => setTarget('new')}>
              Yangi xodim
            </Button>
          )
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="max-sm:col-span-2">
          <TextField label="Qidirish" type="search" placeholder="Ism yoki telefon" value={text} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select
          label="Filial"
          value={branchId}
          onChange={(v) => setParams({ branch: v })}
          options={[{ value: '', label: shownLabel }, ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.name }))]}
        />
        <Select label="Lavozim" value={position} onChange={setPosition} options={[{ value: '', label: 'Hammasi' }, ...Object.entries(POSITION_LABEL).map(([v, l]) => ({ value: v, label: l }))]} />
        <Select
          label="Holat"
          value={active}
          onChange={(v) => setActive(v as '' | 'true' | 'false')}
          options={[
            { value: '', label: 'Hammasi' },
            { value: 'true', label: 'Faol' },
            { value: 'false', label: 'Nofaol' },
          ]}
        />
      </div>
      <ListShell
        query={list}
        isEmpty={page?.items.length === 0}
        empty={{ icon: <IconUsers size={22} />, title: 'Xodim topilmadi', hint: "Filtrlarni o'zgartiring yoki yangi xodim qo'shing." }}
      >
        <ScrollArea className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>F.I.Sh.</th>
                <th className={TH}>Lavozim</th>
                <th className={TH}>Filial</th>
                <th className={TH}>Telefon</th>
                <th className={`${TH} ${NUM}`}>Komissiya</th>
                <th className={`${TH} ${NUM}`}>Oylik reja</th>
                <th className={TH}>PIN</th>
                <th className={TH}>Holat</th>
                <th className={TH}>
                  <span className="sr-only">Amallar</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {page?.items.map((e) => (
                <tr key={e.id} className={e.is_active ? '' : 'text-muted'}>
                  <td className={`${TD} font-medium`}>{e.full_name}</td>
                  <td className={TD}>
                    <span className="flex flex-col items-start gap-1">
                      {POSITION_LABEL[e.position] ?? e.position}
                      <BotBadge linked={e.telegram_linked} />
                    </span>
                  </td>
                  <td className={TD}>{branchName(e.branch_id)}</td>
                  <td className={`${TD} whitespace-nowrap`}>{e.phone ? formatPhone(e.phone) : '—'}</td>
                  <td className={`${TD} ${NUM}`}>{formatPercent(e.seller_commission_pct)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(e.kpi_monthly_target)}</td>
                  <td className={TD}>{e.has_pin ? 'Bor' : '—'}</td>
                  <td className={TD}>
                    <Badge tone={e.is_active ? 'ok' : 'muted'}>{e.is_active ? 'Faol' : 'Nofaol'}</Badge>
                  </td>
                  <td className={TD}>
                    {canManage && (
                      <span className="flex flex-col items-end">
                        <Button variant="ghost" size="sm" icon={<IconEdit size={14} />} onClick={() => setTarget(e)} aria-label={`${e.full_name}ni tahrirlash`}>
                          Tahrirlash
                        </Button>
                        <Button variant="ghost" size="sm" icon={<IconSend size={14} />} onClick={() => setBotFor(e)} aria-label={`${e.full_name}: Telegram bot`}>
                          {e.telegram_linked ? 'Telegram bot' : 'Botga ulash'}
                        </Button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      </ListShell>
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
      {target && <EmployeeForm key={target === 'new' ? 'new' : target.id} employee={target === 'new' ? null : target} defaultBranch={branchId} onClose={() => setTarget(null)} />}
      {botFor && <EmployeeBotDialog key={botFor.id} employee={page?.items.find((e) => e.id === botFor.id) ?? botFor} onClose={() => setBotFor(null)} />}
    </div>
  )
}

function EmployeeForm({ employee, defaultBranch, onClose }: { employee: Employee | null; defaultBranch: string; onClose: () => void }) {
  const save = useSaveEmployee()
  const branches = useAllBranches()
  const me = useMe().data
  const canLink = hasPerm(me, 'org.user.manage') // the server lists the logins only to them
  const canSetPct = hasPerm(me, 'commission.rules') // sent by anyone else, even unchanged, it refuses the whole card
  const users = useUsers({ q: '', offset: 0, limit: 200 }, canLink)
  const init = {
    full_name: employee?.full_name ?? '',
    phone: employee?.phone ?? '',
    position: (employee?.position ?? 'seller'),
    branch_id: employee?.branch_id ?? defaultBranch,
    pin: '',
    seller_commission_pct: toInputDecimal(employee?.seller_commission_pct, '0'),
    kpi_monthly_target: toInputDecimal(employee?.kpi_monthly_target, '0'),
    user_id: employee?.user_id ?? '',
    is_active: employee?.is_active ?? true,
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
    if (!v.full_name.trim()) errs.full_name = 'F.I.Sh. kiritilishi shart'
    const badPhone = phoneError(v.phone)
    if (badPhone) errs.phone = badPhone
    if (!v.branch_id) errs.branch_id = 'Filialni tanlang'
    if (v.pin && !/^\d{4,8}$/.test(v.pin)) errs.pin = 'PIN 4–8 ta raqam'
    const pct = decimalOrNull(v.seller_commission_pct)
    const target = decimalOrNull(v.kpi_monthly_target)
    if (pct === null || Number(pct) < 0 || Number(pct) > 100) errs.seller_commission_pct = '0 dan 100 gacha son kiriting'
    if (target === null || Number(target) < 0) errs.kpi_monthly_target = "0 yoki undan katta son kiriting"
    setLocal(errs)
    if (showInvalid(errs) || pct === null || target === null) return
    const body = {
      full_name: v.full_name.trim(),
      phone: orNull(v.phone),
      position: v.position,
      branch_id: v.branch_id,
      user_id: v.user_id || null,
      ...(canSetPct ? { seller_commission_pct: pct } : {}),
      kpi_monthly_target: target,
      pin: v.pin || null, // edit: sent only when typed (below)
    }
    if (employee) {
      const { pin, ...rest } = body
      save.mutate({ id: employee.id, body: { ...rest, ...(pin ? { pin } : {}), is_active: v.is_active } }, { onSuccess: onClose })
    } else save.mutate({ body }, { onSuccess: onClose })
  }

  return (
    <FormModal
      title={employee ? `Xodim: ${employee.full_name}` : 'Yangi xodim'}
      dirty={dirty}
      pending={save.isPending}
      onSubmit={submit}
      onClose={onClose}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="F.I.Sh." value={v.full_name} onChange={(e) => set('full_name', e.target.value)} error={fe.full_name} />
        <PhoneField label="Telefon" value={v.phone} onChange={(x) => set('phone', x)} error={fe.phone} />
        <Select label="Lavozim" value={v.position} onChange={(x) => set('position', x as Position)} options={Object.entries(POSITION_LABEL).map(([k, l]) => ({ value: k, label: l }))} />
        <Select label="Filial" value={v.branch_id} onChange={(x) => set('branch_id', x)} error={fe.branch_id} options={(branches.data ?? []).filter((b) => b.is_active || b.id === v.branch_id).map((b) => ({ value: b.id, label: b.name }))} />
        <TextField
          label="PIN"
          value={v.pin}
          onChange={(e) => set('pin', e.target.value.replace(/\D/g, '').slice(0, 8))}
          error={fe.pin}
          inputMode="numeric"
          autoComplete="off"
          hint={employee?.has_pin ? "PIN o'rnatilgan. Yangisini kiritsangiz, almashadi" : '4–8 ta raqam'}
        />
        {canLink ? (
          <Select
            label="Bog'langan foydalanuvchi"
            value={v.user_id}
            onChange={(x) => set('user_id', x)}
            options={[{ value: '', label: "Bog'lanmagan" }, ...(users.data?.items ?? []).map((u) => ({ value: u.id, label: `${u.full_name} (${u.login})` }))]}
          />
        ) : (
          <TextField
            label="Bog'langan foydalanuvchi"
            value={v.user_id ? "Bog'langan" : "Bog'lanmagan"}
            disabled
            hint="Buni faqat administrator o'zgartiradi"
          />
        )}
        <TextField label="Sotuvchi komissiyasi, %" value={v.seller_commission_pct} onChange={(e) => set('seller_commission_pct', e.target.value)} error={fe.seller_commission_pct} inputMode="decimal" disabled={!canSetPct} hint={canSetPct ? undefined : "Buni faqat administrator o'zgartiradi"} />
        <AmountField label="Oylik KPI rejasi, so'm" value={v.kpi_monthly_target} onChange={(e) => set('kpi_monthly_target', e.target.value)} error={fe.kpi_monthly_target} />
      </div>
      {employee && <Checkbox label="Faol" checked={v.is_active} onChange={(e) => set('is_active', e.target.checked)} />}
    </FormModal>
  )
}
