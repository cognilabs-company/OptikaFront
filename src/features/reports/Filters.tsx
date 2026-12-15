import type { ReactNode } from 'react'

import { useBranches } from '@/api/branches'
import type { Period } from '@/api/reports'
import { TextField } from '@/components/ui'
import { previousMonth, monthStart, todayIso } from '@/lib/dates'

const SELECT = 'rounded-md border border-field bg-surface px-3 py-2 text-sm text-ink'

export function Select({
  id,
  label,
  value,
  onChange,
  children,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <select id={id} className={SELECT} value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </div>
  )
}

/** "" = every branch the user may see (the backend scopes it). */
export function BranchFilter({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const branches = useBranches().data ?? []
  if (branches.length <= 1) return null
  return (
    <Select id="report-branch" label="Filial" value={value} onChange={onChange}>
      <option value="">Barcha filiallar</option>
      {branches.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </Select>
  )
}

export function PeriodFields({
  period,
  onChange,
}: {
  period: Period
  onChange: (patch: { from?: string; to?: string }) => void
}) {
  const today = todayIso()
  const [pmFrom, pmTo] = previousMonth(today)
  const presets: [string, string, string][] = [
    ['Bugun', today, today],
    ['Shu oy', monthStart(today), today],
    ["O'tgan oy", pmFrom, pmTo],
  ]
  const bad = period.dateFrom > period.dateTo
  return (
    <div className="flex flex-wrap items-end gap-3">
      <TextField
        label="Sanadan"
        type="date"
        value={period.dateFrom}
        max={period.dateTo}
        onChange={(e) => onChange({ from: e.target.value })}
      />
      <TextField
        label="Sanagacha"
        type="date"
        value={period.dateTo}
        min={period.dateFrom}
        onChange={(e) => onChange({ to: e.target.value })}
        error={bad ? "Boshlanish sanasi oxiridan keyin" : undefined}
      />
      <div className="flex gap-1" role="group" aria-label="Tez tanlash">
        {presets.map(([label, f, t]) => {
          const active = period.dateFrom === f && period.dateTo === t
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ from: f, to: t })}
              className={`rounded-md border px-3 py-2 text-sm ${
                active ? 'border-coat bg-coat-soft text-coat-strong' : 'border-field bg-surface text-ink hover:bg-paper'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function ExcelLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      download
      className="inline-flex items-center rounded-md border border-field bg-surface px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
    >
      Excel'ga yuklab olish
    </a>
  )
}

/** One KPI figure above a report. */
export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md border border-line bg-surface px-4 py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold tabular-nums text-ink">
        {value}
        {hint && <span className="block text-xs font-normal text-muted">{hint}</span>}
      </dd>
    </div>
  )
}
