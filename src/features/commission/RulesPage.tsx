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
import { IconChevronDown, IconChevronRight, IconInfo, IconPercent, IconPlus } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Badge, Button, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { ErrorAlert, FormFooter } from '@/features/accounting/common'
import { useBranchNames, useUrlParam } from '@/features/accounting/helpers'
import { FilterCard } from '@/features/reports/Filters'
import { addDays, todayIso } from '@/lib/dates'
import { formatDate, formatPercent } from '@/lib/format'
import { isDecimal, normalizeAmount } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

import { EndRuleModal } from './EndRuleModal'
import { BASE_LABEL, ROLE_LABEL } from './labels'
import { groupRules, type RuleState } from './rules'
import { ScrollArea } from '@/components/ScrollArea'

const pctOk = (s: string) => isDecimal(normalizeAmount(s)) && Number(normalizeAmount(s)) >= 0 && Number(normalizeAmount(s)) <= 100
/** 0% is a rate of its own: it also keeps the more general rules from applying. */
const zeroHint = (s: string) => (pctOk(s) && Number(normalizeAmount(s)) === 0 ? 'Komissiya yozilmaydi, umumiy foiz ham ishlamaydi' : undefined)

const STATE_BADGE: Partial<Record<RuleState, { tone: 'warn' | 'coat' | 'neutral'; label: string }>> = {
  lastDay: { tone: 'warn', label: 'Bugun oxirgi kun' },
  ending: { tone: 'warn', label: 'Tugash kuni belgilangan' },
  planned: { tone: 'coat', label: 'Hali boshlanmagan' },
  stopped: { tone: 'neutral', label: "To'xtagan" },
}

export function RulesPage() {
  const me = useMe().data
  const canEdit = hasPerm(me, 'commission.rules')
  const [role, setRole] = useUrlParam('role')
  const [personalParam, setPersonalParam] = useUrlParam('personal')
  const personal = personalParam === 'true' ? true : personalParam === 'false' ? false : undefined
  const rules = useRules(role, personal)
  const branchName = useBranchNames()
  const [creating, setCreating] = useState(false)
  const [changing, setChanging] = useState<{ rule: Rule; zero?: boolean } | null>(null)
  /** the rule being stopped or deleted; `back`: the one to return to after its planned version is gone */
  const [ending, setEnding] = useState<{ id: string; back?: string } | null>(null)
  const [showStopped, setShowStopped] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const today = todayIso()
  const groups = groupRules(rules.data?.items ?? [], today)
  const stopped = groups.filter((g) => g.state === 'stopped').length
  const visible = showStopped ? groups : groups.filter((g) => g.state !== 'stopped')
  const endingGroup = ending && groups.find((g) => g.versions.some((v) => v.id === ending.id))
  const endingRule = endingGroup?.versions.find((v) => v.id === ending?.id)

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
      {canEdit && groups.length > 0 && <EndHelp />}
      {rules.isError && <ErrorState message={errorMessage(rules.error)} onRetry={() => void rules.refetch()} />}
      {rules.isPending && <SkeletonRows />}
      {rules.data && groups.length === 0 && <EmptyState icon={<IconPercent size={22} />} title="Qoida yo'q" hint="Shifokor, usta va sotuvchi komissiya qoidalari shu yerda ko'rinadi." />}
      {groups.length > 0 && visible.length === 0 && <EmptyState icon={<IconPercent size={22} />} title="Amaldagi qoida yo'q" hint="Hamma qoida to'xtagan." />}
      {visible.length > 0 && (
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
              {visible.map((g) => {
                const { cur, later, state } = g
                const badge = STATE_BADGE[state]
                const name = `${ROLE_LABEL[cur.role]}, ${cur.category_name ?? 'hamma kategoriya'}`
                return (
                  <Fragment key={g.key}>
                    <tr className={state === 'stopped' ? 'text-muted' : undefined}>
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
                      <td className={TD}>
                        <span className="whitespace-nowrap">{cur.valid_from ? formatDate(cur.valid_from) : '—'} –</span>{' '}
                        <span className="whitespace-nowrap">{cur.valid_to ? formatDate(cur.valid_to) : state === 'planned' ? 'muddatsiz' : 'hozirgacha'}</span>
                        {g.versions.length > 1 && <span className="ml-2 text-xs whitespace-nowrap text-muted">({g.versions.length} versiya)</span>}
                        {badge && (
                          <span className="mt-1 block">
                            <Badge tone={badge.tone}>{badge.label}</Badge>
                          </span>
                        )}
                        {later?.valid_from && (
                          <span className="mt-1 block text-xs text-muted">
                            {formatDate(later.valid_from)} dan {formatPercent(later.pct)}
                          </span>
                        )}
                      </td>
                      <td className={`${TD} text-right`}>
                        {canEdit && (
                          <div className="flex flex-col justify-end gap-1.5 py-1 xl:flex-row xl:gap-2">
                            {state !== 'stopped' && state !== 'lastDay' && (
                              <Button variant="secondary" size="sm" onClick={() => setChanging({ rule: cur })}>
                                Foizni o'zgartirish
                              </Button>
                            )}
                            {cur.can_delete ? (
                              <Button variant="danger" size="sm" title="Hali ishlatilmagan: butunlay o'chadi" aria-label={`O'chirish: ${name}`} onClick={() => setEnding({ id: cur.id })}>
                                O'chirish
                              </Button>
                            ) : (
                              (state === 'active' || state === 'ending') && (
                                <Button variant="danger" size="sm" title="Savdolarda ishlatilgan: o'chmaydi, to'xtatiladi" aria-label={`To'xtatish: ${name}`} onClick={() => setEnding({ id: cur.id })}>
                                  To'xtatish
                                </Button>
                              )
                            )}
                          </div>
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
                                {v.id === cur.id && state !== 'stopped' && state !== 'planned' && <Badge tone="ok">Joriy</Badge>}
                                {(v.valid_from ?? '') > today && <Badge tone="coat">Hali boshlanmagan</Badge>}
                                {v.note && <span className="text-muted">{v.note}</span>}
                                {canEdit && v.can_delete && v.id !== cur.id && (
                                  <Button variant="danger" size="sm" aria-label={`Versiyani o'chirish: ${formatPercent(v.pct)}`} onClick={() => setEnding({ id: v.id })}>
                                    O'chirish
                                  </Button>
                                )}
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
      {stopped > 0 && (
        <div>
          <Button variant="ghost" size="sm" aria-expanded={showStopped} icon={showStopped ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />} onClick={() => setShowStopped(!showStopped)}>
            To'xtagan qoidalar ({stopped})
          </Button>
        </div>
      )}
      {creating && <RuleModal onClose={() => setCreating(false)} />}
      {changing && <ChangeModal rule={changing.rule} zero={changing.zero} onClose={() => setChanging(null)} />}
      {ending && endingGroup && endingRule && (
        <EndRuleModal
          key={ending.id}
          group={endingGroup}
          rule={endingRule}
          onClose={() => setEnding(null)}
          onDeleted={() => setEnding(ending.back ? { id: ending.back } : null)}
          onDeleteLater={(later) => setEnding({ id: later.id, back: ending.id })}
          onZero={(rule) => {
            setEnding(null)
            setChanging({ rule, zero: true })
          }}
        />
      )}
    </div>
  )
}

/** Why one rule has "delete" and another only "stop": answered on the page, before anybody has to ask. */
function EndHelp() {
  const [open, setOpen] = useState(false)
  return (
    <section>
      <Button variant="ghost" size="sm" aria-expanded={open} icon={<IconInfo size={16} />} onClick={() => setOpen(!open)}>
        Qoidani o'chirish va to'xtatish farqi
      </Button>
      {open && (
        <div className="mt-2 grid gap-3 rounded-lg border border-line bg-surface p-4 text-sm sm:grid-cols-3">
          <div>
            <p className="font-semibold text-ink">O'chirish</p>
            <p className="mt-1 text-muted">Hali birorta savdoga ta'sir qilmagan qoida uchun, masalan xato ochilgan bo'lsa. Butunlay yo'qoladi.</p>
          </div>
          <div>
            <p className="font-semibold text-ink">To'xtatish</p>
            <p className="mt-1 text-muted">Savdolarda ishlatilgan qoida uchun. Tanlangan kundan keyin ishlamaydi, hisoblangan komissiyalar o'zgarmaydi.</p>
          </div>
          <div>
            <p className="font-semibold text-ink">0% qo'yish</p>
            <p className="mt-1 text-muted">Komissiya umuman yozilmasin desangiz. To'xtatilgan qoida o'rnida esa umumiyroq foiz ishlab ketishi mumkin.</p>
          </div>
          <p className="text-muted sm:col-span-3">Qaysi tugma chiqishini tizim o'zi aniqlaydi: qoida birorta savdoga tushgan zahoti "O'chirish" o'rniga "To'xtatish" chiqadi.</p>
        </div>
      )}
    </section>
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
          <TextField label="Foiz (%)" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} hint={zeroHint(pct)} error={pct !== '' && !pctOk(pct) ? "0 dan 100 gacha son kiriting" : undefined} required />
          <DateField label="Boshlanish sanasi" value={from} onChange={setFrom} />
          <DateField label="Tugash sanasi" value={to} min={from} onChange={setTo} />
        </div>
        <TextField label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
        <ErrorAlert error={create.error} />
      </form>
    </Modal>
  )
}

/** `zero`: opened from "stop" to pay nothing at all, from tomorrow on. */
function ChangeModal({ rule, zero = false, onClose }: { rule: Rule; zero?: boolean; onClose: () => void }) {
  const change = useChangeRule()
  const today = todayIso()
  const started = rule.valid_from && rule.valid_from >= today ? rule.valid_from : null // a new version starts later than this one
  const [pct, setPct] = useState(zero ? '0' : '')
  const [base, setBase] = useState<CommissionBase>(rule.base)
  const [from, setFrom] = useState(started ? addDays(started, 1) : zero ? addDays(today, 1) : today)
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
        <TextField label="Yangi foiz (%)" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} hint={zeroHint(pct)} error={pct !== '' && !pctOk(pct) ? "0 dan 100 gacha son kiriting" : undefined} required />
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
