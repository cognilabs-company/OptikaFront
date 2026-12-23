import { useState } from 'react'

import { usePartnerOptions } from '@/api/accounting'
import { useBranches } from '@/api/branches'
import { type AccrualSummaryRow, useAccrualSummary, useAccruals } from '@/api/commission'
import { errorMessage } from '@/api/errors'
import { DateField } from '@/components/DateField'
import { IconChevronRight, IconPercent } from '@/components/icons'
import { Pager } from '@/components/Pager'
import { ScrollArea } from '@/components/ScrollArea'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Button, EmptyState, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { useBranchNames, useUrlParam } from '@/features/accounting/helpers'
import { usePartnerSearch } from '@/features/accounting/usePartnerSearch'
import { Segmented } from '@/components/Segmented'
import { FilterCard } from '@/features/reports/Filters'
import { formatDate, formatMoney, formatPercent, MONTH_NAMES } from '@/lib/format'
import { fromTiyin, toTiyin } from '@/lib/money'
import { usePaging } from '@/lib/urlParams'

import { ROLE_LABEL } from './labels'

type View = 'group' | 'list'
type Period = 'month' | 'day'

/**
 * Hisoblanganlar. "Guruhlangan" (default): like Odoo's pivot, each person's commission summed, then split by branch,
 * then by month or day. "Ro'yxat": every accrual line. Both take the same filters (role, person, branch, dates).
 */
export function AccrualsPage() {
  const [role, setRole] = useUrlParam('role')
  const [beneficiaryId, setBeneficiary] = useUrlParam('who')
  const [branchId, setBranch] = useUrlParam('branch')
  const [dateFrom, setFrom] = useUrlParam('from')
  const [dateTo, setTo] = useUrlParam('to')
  const [viewParam, setView] = useUrlParam('view')
  const [periodParam, setPeriod] = useUrlParam('period')
  const view: View = viewParam === 'list' ? 'list' : 'group'
  const period: Period = periodParam === 'day' ? 'day' : 'month'
  const branches = useBranches().data ?? []
  const { search, ...doctors } = usePartnerSearch(role === '' || role === 'doctor' ? 'doctor' : '', beneficiaryId)
  const employees = usePartnerOptions('employee', '')
  const people = [
    ...doctors.options,
    ...(role !== 'doctor' ? (employees.data ?? []) : []),
  ]
  const filters = { role, beneficiaryId, branchId, dateFrom, dateTo }

  return (
    <div className="flex flex-col gap-4">
      <FilterCard>
        <div className="w-full sm:w-44">
          <Select
            label="Rol"
            value={role}
            onChange={(v) => {
              setRole(v)
              setBeneficiary('')
              doctors.reset()
            }}
            options={[
              { value: '', label: 'Hammasi' },
              ...Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label })),
            ]}
          />
        </div>
        {search && (
          <div className="w-full sm:w-52">
            <TextField label={search.label} value={search.text} maxLength={64} onChange={(e) => search.setText(e.target.value)} placeholder={search.placeholder} />
          </div>
        )}
        <div className="w-full sm:w-60">
          <Select
            label="Kimga"
            value={beneficiaryId}
            onChange={(v) => {
              doctors.remember(v)
              setBeneficiary(v)
            }}
            options={[{ value: '', label: 'Hammasi' }, ...people]}
          />
        </div>
        {branches.length > 1 && (
          <div className="w-full sm:w-48">
            <Select
              label="Filial"
              value={branchId}
              onChange={setBranch}
              options={[
                { value: '', label: 'Barcha filiallar' },
                ...branches.map((b) => ({ value: b.id, label: b.name })),
              ]}
            />
          </div>
        )}
        <div className="w-full sm:w-44">
          <DateField label="Sanadan" value={dateFrom} max={dateTo || undefined} onChange={setFrom} />
        </div>
        <div className="w-full sm:w-44">
          <DateField label="Sanagacha" value={dateTo} min={dateFrom || undefined} onChange={setTo} />
        </div>
      </FilterCard>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          legend="Ko'rinish"
          name="accrual-view"
          value={view}
          onChange={(v) => setView(v === 'group' ? '' : v)}
          options={[
            { id: 'group', label: 'Guruhlangan' },
            { id: 'list', label: "Ro'yxat" },
          ]}
        />
        {view === 'group' && (
          <Segmented
            legend="Davr"
            name="accrual-period"
            value={period}
            onChange={(v) => setPeriod(v === 'month' ? '' : v)}
            options={[
              { id: 'month', label: 'Oylar' },
              { id: 'day', label: 'Kunlar' },
            ]}
          />
        )}
      </div>
      {view === 'group' ? <Grouped filters={filters} period={period} /> : <List filters={filters} />}
    </div>
  )
}

type Filters = { role: string; beneficiaryId: string; branchId: string; dateFrom: string; dateTo: string }

interface Node {
  key: string
  label: string
  sub?: string
  base: bigint
  amount: bigint
  orders: number
  children: Node[]
}

/** Leaf rows (person × role × branch × period) folded into person → branch → period. */
function buildTree(rows: AccrualSummaryRow[], period: Period): Node[] {
  const people = new Map<string, Node>()
  for (const r of rows) {
    const pk = `${r.beneficiary_id}|${r.role}`
    let p = people.get(pk)
    if (!p) {
      p = { key: pk, label: r.name, sub: ROLE_LABEL[r.role], base: 0n, amount: 0n, orders: 0, children: [] }
      people.set(pk, p)
    }
    let b = p.children.find((c) => c.key === `${pk}|${r.branch_id}`)
    if (!b) {
      b = { key: `${pk}|${r.branch_id}`, label: r.branch, base: 0n, amount: 0n, orders: 0, children: [] }
      p.children.push(b)
    }
    const leaf: Node = {
      key: `${b.key}|${r.period}`,
      label: periodLabel(r.period, period),
      base: toTiyin(r.base_amount),
      amount: toTiyin(r.amount),
      orders: r.orders,
      children: [],
    }
    b.children.push(leaf)
    for (const n of [p, b]) {
      n.base += leaf.base
      n.amount += leaf.amount
      n.orders += leaf.orders
    }
  }
  const out = [...people.values()]
  for (const p of out) p.children.forEach((b) => b.children.sort((x, y) => (x.key < y.key ? 1 : -1))) // newest first
  return out.sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0))
}

function periodLabel(p: string, period: Period): string {
  if (period === 'day') return formatDate(p)
  const [y, m] = p.split('-')
  return `${MONTH_NAMES[Number(m) - 1] ?? m} ${y}`
}

function pctOf(n: Node): string | null {
  return n.base > 0n ? formatPercent(String(Number((n.amount * 10000n) / n.base) / 100)) : null
}

function Grouped({ filters, period }: { filters: Filters; period: Period }) {
  const q = useAccrualSummary({ ...filters, period }, true)
  const [open, setOpen] = useState<Set<string>>(new Set())
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  if (q.isPending) return <SkeletonRows />
  const tree = buildTree(q.data, period)
  if (tree.length === 0)
    return (
      <EmptyState
        icon={<IconPercent size={22} />}
        title="Hisoblangan komissiya yo'q"
        hint="Komissiya hisoblangach, har bir odamning summasi filial va oylar bo'yicha shu yerda ko'rinadi."
      />
    )
  const toggle = (k: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })
  const allKeys = tree.flatMap((p) => [p.key, ...p.children.map((b) => b.key)])
  const allOpen = allKeys.every((k) => open.has(k))
  const total = tree.reduce((s, p) => s + p.amount, 0n)

  const row = (n: Node, depth: 0 | 1 | 2) => {
    const expandable = n.children.length > 0
    const isOpen = open.has(n.key)
    const pad = ['pl-3', 'pl-9', 'pl-16'][depth]
    const pct = pctOf(n)
    return (
      <tr key={n.key} className={depth === 0 ? 'bg-paper/60' : undefined}>
        <th scope="row" className={`${TD} ${pad} text-left font-normal`}>
          {expandable ? (
            <button
              type="button"
              onClick={() => toggle(n.key)}
              aria-expanded={isOpen}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-sm text-left hover:text-coat focus-visible:outline-2 focus-visible:outline-coat"
            >
              <IconChevronRight
                size={16}
                className={`shrink-0 text-muted transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-90' : ''}`}
              />
              <span className={depth === 0 ? 'font-semibold text-ink' : 'font-medium text-ink'}>{n.label}</span>
              {n.sub && <span className="text-xs text-muted">· {n.sub}</span>}
            </button>
          ) : (
            <span className="text-ink">{n.label}</span>
          )}
        </th>
        <td className={`${TD} ${NUM} text-muted`}>{n.orders}</td>
        <td className={`${TD} ${NUM}`}>{formatMoney(fromTiyin(n.base))}</td>
        <td className={`${TD} ${NUM} text-muted`}>{pct ?? '—'}</td>
        <td className={`${TD} ${NUM} ${depth === 0 ? 'font-semibold' : ''}`}>{formatMoney(fromTiyin(n.amount))}</td>
      </tr>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => setOpen(allOpen ? new Set() : new Set(allKeys))}>
          {allOpen ? 'Hammasini yopish' : 'Hammasini ochish'}
        </Button>
      </div>
      <ScrollArea className={`${WRAP} ${q.isPlaceholderData ? 'opacity-60' : ''}`}>
        <table className={TABLE}>
          <caption className="sr-only">
            Komissiya: odam, filial va {period === 'month' ? 'oylar' : 'kunlar'} bo'yicha
          </caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>
                Kimga → filial → {period === 'month' ? 'oy' : 'kun'}
              </th>
              <th scope="col" className={`${TH} ${NUM}`}>
                Sotuvlar
              </th>
              <th scope="col" className={`${TH} ${NUM}`}>
                Baza
              </th>
              <th scope="col" className={`${TH} ${NUM}`} title="Komissiya ÷ baza (o'rtacha)">
                O'rtacha foiz
              </th>
              <th scope="col" className={`${TH} ${NUM}`}>
                Komissiya
              </th>
            </tr>
          </thead>
          <tbody>
            {tree.flatMap((p) => [
              row(p, 0),
              ...(open.has(p.key)
                ? p.children.flatMap((b) => [row(b, 1), ...(open.has(b.key) ? b.children.map((x) => row(x, 2)) : [])])
                : []),
            ])}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={4} className={`${TD} text-left`}>
                Jami
              </th>
              <td className={`${TD} ${NUM} font-semibold`}>{formatMoney(fromTiyin(total))}</td>
            </tr>
          </tfoot>
        </table>
      </ScrollArea>
    </div>
  )
}

function List({ filters }: { filters: Filters }) {
  const [offset, setOffset] = usePaging()
  const accruals = useAccruals({ ...filters, offset })
  const branchName = useBranchNames()
  const page = accruals.data
  return (
    <>
      {accruals.isError && (
        <ErrorState message={errorMessage(accruals.error)} onRetry={() => void accruals.refetch()} />
      )}
      {accruals.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconPercent size={22} />}
          title="Hisoblangan komissiya yo'q"
          hint="Komissiya hisoblangach, sotuv bo'yicha qatorlar shu yerda ko'rinadi."
        />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea className={`${WRAP} ${accruals.isPlaceholderData ? 'opacity-60' : ''}`}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Sotuv sanasi</th>
                <th className={TH}>Kimga</th>
                <th className={TH}>Rol</th>
                <th className={TH}>Filial</th>
                <th className={`${TH} ${NUM}`}>Baza</th>
                <th className={`${TH} ${NUM}`}>Foiz</th>
                <th className={`${TH} ${NUM}`}>Komissiya</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((a) => (
                <tr key={a.id}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(a.order_date)}</td>
                  <td className={`${TD} font-medium`}>{a.beneficiary_name ?? '—'}</td>
                  <td className={TD}>{ROLE_LABEL[a.role]}</td>
                  <td className={TD}>{branchName(a.branch_id)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(a.base_amount)}</td>
                  <td className={`${TD} ${NUM}`}>{formatPercent(a.pct)}</td>
                  <td className={`${TD} ${NUM}`}>{formatMoney(a.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={page.limit} offset={offset} onChange={setOffset} />}
    </>
  )
}
