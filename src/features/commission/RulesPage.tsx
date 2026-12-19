import { Fragment, useState } from 'react'

import { useMe } from '@/api/auth'
import { useBranches } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { type CommissionBase, type CommissionRole, type Rule, useChangeRule, useCreateRule, useRules } from '@/api/commission'
import { useDoctorList } from '@/api/customers'
import { useCategories } from '@/api/stock'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconChevronDown, IconChevronRight, IconPercent, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { ErrorAlert, FormFooter } from '@/features/accounting/common'
import { useBranchNames, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { todayIso } from '@/lib/dates'
import { formatDate, formatPercent } from '@/lib/format'
import { isDecimal, normalizeAmount } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

import { BASE_LABEL, ROLE_LABEL } from './labels'
import { ScrollArea } from '@/components/ScrollArea'

interface Group {
  key: string
  versions: Rule[] // newest first
}

/** Versions of one rule share role × doctor × category × branch; the newest is the current one. */
function group(rules: Rule[]): Group[] {
  const map = new Map<string, Rule[]>()
  for (const r of rules) {
    const k = `${r.role}|${r.doctor_id ?? ''}|${r.category_id ?? ''}|${r.branch_id ?? ''}`
    map.set(k, [...(map.get(k) ?? []), r])
  }
  return [...map.entries()]
    .map(([key, versions]) => ({ key, versions: versions.sort((a, b) => (b.valid_from ?? '').localeCompare(a.valid_from ?? '')) }))
    .sort((a, b) => a.key.localeCompare(b.key))
}

const pctOk = (s: string) => isDecimal(normalizeAmount(s)) && Number(normalizeAmount(s)) > 0 && Number(normalizeAmount(s)) <= 100

export function RulesPage() {
  const me = useMe().data
  const canEdit = hasPerm(me, 'commission.rules')
  const [role, setRole] = useUrlParam('role')
  const [personalParam, setPersonalParam] = useUrlParam('personal')
  const personal = personalParam === 'true' ? true : personalParam === 'false' ? false : undefined
  const rules = useRules(role, personal)
  const branchName = useBranchNames()
  const [creating, setCreating] = useState(false)
  const [changing, setChanging] = useState<Rule | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const groups = group(rules.data?.items ?? [])
  const today = todayIso()

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-52">
          <Select label="Rol" value={role} onChange={setRole} options={[{ value: '', label: 'Hammasi' }, ...Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }))]} />
        </div>
        {(role === '' || role === 'doctor') && (
          <div className="w-full sm:w-44">
            <Select
              label="Shifokor qoidasi"
              value={personalParam}
              onChange={setPersonalParam}
              options={[
                { value: '', label: 'Hammasi' },
                { value: 'true', label: 'Shaxsiy' },
                { value: 'false', label: 'Umumiy' },
              ]}
            />
          </div>
        )}
        {canEdit && (
          <Button className="sm:ml-auto" icon={<IconPlus size={16} />} onClick={() => setCreating(true)}>
            Yangi qoida
          </Button>
        )}
      </FilterCard>
      {rules.isError && <ErrorState message={errorMessage(rules.error)} onRetry={() => void rules.refetch()} />}
      {rules.isPending && <SkeletonRows />}
      {rules.data && groups.length === 0 && <EmptyState icon={<IconPercent size={22} />} title="Qoida yo'q" hint="Shifokor, usta va sotuvchi komissiya qoidalari shu yerda ko'rinadi." />}
      {groups.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}><span className="sr-only">Versiyalar</span></th>
                <th className={TH}>Rol</th>
                <th className={TH}>Shifokor</th>
                <th className={TH}>Kategoriya</th>
                <th className={TH}>Filial</th>
                <th className={`${TH} ${NUM}`}>Foiz</th>
                <th className={TH}>Baza</th>
                <th className={TH}>Amal qilish</th>
                <th className={TH}><span className="sr-only">Amallar</span></th>
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => {
                const cur = g.versions.find((v) => (!v.valid_to || v.valid_to >= today) && (v.valid_from ?? '') <= today) ?? g.versions[0]
                if (!cur) return null
                return (
                  <Fragment key={g.key}>
                    <tr>
                      <td className={TD}>
                        {g.versions.length > 1 && (
                          <button type="button" aria-expanded={open === g.key} aria-label="Versiyalar tarixi" className="rounded-md p-1 text-muted hover:bg-line-soft hover:text-ink" onClick={() => setOpen(open === g.key ? null : g.key)}>
                            {open === g.key ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
                          </button>
                        )}
                      </td>
                      <td className={`${TD} font-medium`}>{ROLE_LABEL[cur.role]}</td>
                      <td className={TD}>
                        {cur.role === 'doctor' ? (
                          cur.doctor_name ? (
                            <Badge tone="coat">{cur.doctor_name}</Badge>
                          ) : (
                            <span className="text-muted">Hamma shifokor</span>
                          )
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className={TD}>{cur.category_name ?? 'Hamma kategoriya'}</td>
                      <td className={TD}>{cur.branch_id ? branchName(cur.branch_id) : 'Hamma filial'}</td>
                      <td className={`${TD} ${NUM} font-semibold`}>{formatPercent(cur.pct)}</td>
                      <td className={TD}>{BASE_LABEL[cur.base]}</td>
                      <td className={`${TD} whitespace-nowrap`}>
                        {cur.valid_from ? formatDate(cur.valid_from) : '—'} – {cur.valid_to ? formatDate(cur.valid_to) : 'hozirgacha'}
                        {g.versions.length > 1 && <span className="ml-2 text-xs text-muted">({g.versions.length} versiya)</span>}
                      </td>
                      <td className={`${TD} text-right`}>
                        {canEdit && (!cur.valid_to || cur.valid_to >= today) && (
                          <Button variant="secondary" size="sm" onClick={() => setChanging(cur)}>
                            Foizni o'zgartirish
                          </Button>
                        )}
                      </td>
                    </tr>
                    {open === g.key && (
                      <tr>
                        <td colSpan={9} className="border-b border-line-soft bg-paper px-3 py-3">
                          <p className="mb-2 text-xs font-medium text-muted">Versiyalar tarixi (eski sotuvlar o'z davridagi foizda qoladi)</p>
                          <ul className="flex flex-col gap-1.5 text-sm">
                            {g.versions.map((v) => (
                              <li key={v.id} className="flex flex-wrap items-center gap-x-3">
                                <span className="w-16 font-semibold tabular-nums">{formatPercent(v.pct)}</span>
                                <span>{BASE_LABEL[v.base]}</span>
                                <span className="text-muted">{v.valid_from ? formatDate(v.valid_from) : '—'} – {v.valid_to ? formatDate(v.valid_to) : 'hozirgacha'}</span>
                                {v.id === cur.id && <Badge tone="ok">Joriy</Badge>}
                                {v.note && <span className="text-muted">{v.note}</span>}
                              </li>
                            ))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {creating && <RuleModal onClose={() => setCreating(false)} />}
      {changing && <ChangeModal rule={changing} onClose={() => setChanging(null)} />}
    </div>
  )
}

function RuleModal({ onClose }: { onClose: () => void }) {
  const create = useCreateRule()
  const branches = useBranches().data ?? []
  const categories = useCategories().data ?? []
  const doctors = useDoctorList({ q: '', active: true }).data ?? []
  const [role, setRole] = useState<CommissionRole>('seller')
  const [doctorId, setDoctorId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [pct, setPct] = useState('')
  const [base, setBase] = useState<CommissionBase>('amount')
  const [from, setFrom] = useState(todayIso())
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const valid = pctOk(pct) && from !== '' && (to === '' || to >= from)
  return (
    <Modal open onClose={onClose} title="Yangi komissiya qoidasi" footer={<FormFooter formId="rule-form" onCancel={onClose} loading={create.isPending} disabled={!valid} />}>
      <form
        id="rule-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid)
            create.mutate(
              {
                role,
                doctor_id: role === 'doctor' ? doctorId || null : null,
                category_id: categoryId || null,
                branch_id: branchId || null,
                pct: normalizeAmount(pct),
                base,
                valid_from: from,
                valid_to: to || null,
                note: note.trim() || null,
              },
              { onSuccess: onClose },
            )
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Rol"
            value={role}
            onChange={(v) => {
              setRole(v as CommissionRole)
              if (v !== 'doctor') setDoctorId('')
            }}
            options={Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }))}
          />
          {role === 'doctor' && (
            <Select
              label="Shifokor (ixtiyoriy)"
              value={doctorId}
              onChange={setDoctorId}
              options={[
                { value: '', label: 'Hamma shifokor (umumiy)' },
                ...doctors.map((d) => ({ value: d.id, label: d.full_name })),
              ]}
              hint="Shaxsiy foiz har doim umumiydan ustun"
            />
          )}
          <Select label="Baza" value={base} onChange={(v) => setBase(v as CommissionBase)} options={Object.entries(BASE_LABEL).map(([value, label]) => ({ value, label }))} />
          <Select label="Kategoriya" value={categoryId} onChange={setCategoryId} options={[{ value: '', label: 'Hamma kategoriya' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]} />
          <Select label="Filial" value={branchId} onChange={setBranchId} options={[{ value: '', label: 'Hamma filial' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} />
          <TextField label="Foiz (%)" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} error={pct !== '' && !pctOk(pct) ? "0 dan 100 gacha son kiriting" : undefined} required />
          <DateField label="Boshlanish sanasi" value={from} onChange={setFrom} />
          <DateField label="Tugash sanasi" value={to} min={from} onChange={setTo} />
        </div>
        <TextField label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
        <ErrorAlert error={create.error} />
      </form>
    </Modal>
  )
}

function ChangeModal({ rule, onClose }: { rule: Rule; onClose: () => void }) {
  const change = useChangeRule()
  const [pct, setPct] = useState('')
  const [base, setBase] = useState<CommissionBase>(rule.base)
  const [from, setFrom] = useState(todayIso())
  // backend (commission/service.change_rule): the new version starts after the current one and before it closes
  const afterStart = rule.valid_from ? from > rule.valid_from : true
  const beforeEnd = !rule.valid_to || from <= rule.valid_to
  const valid = pctOk(pct) && from !== '' && afterStart && beforeEnd
  return (
    <Modal open onClose={onClose} size="sm" title="Foizni o'zgartirish" description={`${ROLE_LABEL[rule.role]}: hozir ${formatPercent(rule.pct)}. Yangi versiya yaratiladi, eski sotuvlar eski foizda qoladi.`} footer={<FormFooter formId="change-form" onCancel={onClose} loading={change.isPending} disabled={!valid} />}>
      <form
        id="change-form"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) change.mutate({ id: rule.id, body: { pct: normalizeAmount(pct), base: base === rule.base ? null : base, valid_from: from } }, { onSuccess: onClose })
        }}
      >
        <TextField label="Yangi foiz (%)" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} error={pct !== '' && !pctOk(pct) ? "0 dan 100 gacha son kiriting" : undefined} required />
        <Select label="Baza" value={base} onChange={(v) => setBase(v as CommissionBase)} options={Object.entries(BASE_LABEL).map(([value, label]) => ({ value, label }))} />
        <DateField
          label="Amal qilish boshlanishi"
          value={from}
          onChange={setFrom}
          max={rule.valid_to ?? undefined}
          error={from && !afterStart ? "Yangi versiya joriy versiya boshlanganidan keyin boshlanishi kerak" : undefined}
        />
        <ErrorAlert error={change.error} />
      </form>
    </Modal>
  )
}
