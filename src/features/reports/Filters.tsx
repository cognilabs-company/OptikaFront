import type { ReactNode } from 'react'

import { useBranches } from '@/api/branches'
import type { Period } from '@/api/reports'
import { DateField } from '@/components/DateField'
import { Select } from '@/components/Select'
import { IconDownload } from '@/components/icons'
import { Card, StatCard } from '@/components/ui'
import { useShownLabel } from '@/lib/currentBranch'
import { previousMonth, monthStart, todayIso } from '@/lib/dates'

/** The filter panel above every report: fields wrap onto new rows on narrow screens. */
export function FilterCard({ children }: { children: ReactNode }) {
  return (
    <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
      {children}
    </Card>
  )
}

/** A select field that keeps its width sensible inside the filter card. */
export function FilterSelect(props: React.ComponentProps<typeof Select>) {
  return (
    <div className="w-full min-w-44 sm:w-auto">
      <Select {...props} />
    </div>
  )
}

/** Narrows a page to one branch; "" = the branches ticked in the menu (usePageBranches turns it into the request). */
export function BranchFilter({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const branches = useBranches().data ?? []
  const shownLabel = useShownLabel()
  if (branches.length <= 1) return null
  return (
    <FilterSelect
      id="report-branch"
      label="Filial"
      value={value}
      onChange={onChange}
      options={[{ value: '', label: shownLabel }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
    />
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
    <>
      <div className="w-full sm:w-44">
        <DateField
          label="Sanadan"
          value={period.dateFrom}
          max={period.dateTo}
          onChange={(iso) => onChange({ from: iso })}
        />
      </div>
      <div className="w-full sm:w-44">
        <DateField
          label="Sanagacha"
          value={period.dateTo}
          min={period.dateFrom}
          onChange={(iso) => onChange({ to: iso })}
          error={bad ? 'Boshlanish sanasi oxiridan keyin' : undefined}
        />
      </div>
      <div
        className="inline-flex h-10 items-center gap-0.5 rounded-full border border-line bg-paper p-1"
        role="group"
        aria-label="Tez tanlash"
      >
        {presets.map(([label, f, t]) => {
          const active = period.dateFrom === f && period.dateTo === t
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ from: f, to: t })}
              className={`h-full rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-coat ${
                active ? 'bg-coat text-on-coat' : 'text-ink hover:bg-line-soft'
              }`}
            >
              {label}
            </button>
          )
        })}
      </div>
    </>
  )
}

export function ExcelLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      download
      className="inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-field hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat sm:ml-auto"
    >
      <IconDownload size={16} />
      Excel'ga yuklab olish
    </a>
  )
}

/** One KPI figure above a report. */
export function Stat({
  label,
  value,
  hint,
  icon,
  tone,
}: {
  label: string
  value: string
  hint?: string
  icon?: ReactNode
  tone?: 'coat' | 'ok' | 'warn' | 'danger'
}) {
  return <StatCard label={label} value={value} hint={hint} icon={icon} tone={tone} />
}

/** KPI row: responsive grid of Stat cards. */
export const STAT_GRID = 'grid gap-3 sm:grid-cols-2 xl:grid-cols-4'
