import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { type PaymentGroup, usePaymentGroups } from '@/api/pos'
import type { Register } from '@/api/types'
import { ScrollArea } from '@/components/ScrollArea'
import { Segmented } from '@/components/Segmented'
import { Select } from '@/components/Select'
import { IconChevronRight, IconWallet } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { monthStart, todayIso, weekStart } from '@/lib/dates'
import { formatDate, formatMoney, formatMonth } from '@/lib/format'
import { toTiyin } from '@/lib/money'

type PeriodKey = 'all' | 'today' | 'week' | 'month'
const PERIODS: { id: PeriodKey; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'today', label: 'Bugun' },
  { id: 'week', label: 'Shu hafta' },
  { id: 'month', label: 'Shu oy' },
]

interface PayNode {
  key: string
  label: string
  count: number
  received: bigint
  credit: bigint
  children: PayNode[]
}

function buildTree(rows: PaymentGroup[]): PayNode[] {
  const roots: PayNode[] = []
  for (const r of rows) {
    let list = roots
    let path = ''
    for (const k of r.keys) {
      path = `${path}/${k.type}:${k.id ?? 'null'}`
      let node = list.find((n) => n.key === path)
      if (!node) {
        const label =
          k.id === null || !k.label
            ? 'Belgilanmagan'
            : k.type === 'day'
              ? formatDate(k.label)
              : k.type === 'month'
                ? formatMonth(k.label)
                : k.label
        node = {
          key: path,
          label,
          count: 0,
          received: 0n,
          credit: 0n,
          children: [],
        }
        list.push(node)
      }
      node.count += r.count
      node.received += toTiyin(r.received)
      node.credit += toTiyin(r.credit)
      list = node.children
    }
  }
  return roots
}

/** In-POS Payments view grouped by Oy → Kun (or Usul) via GET /pos/payments/groups. */
export function PosPaymentsTab({ register }: { register: Register }) {
  const [period, setPeriod] = useState<PeriodKey>('month')
  const [methodId, setMethodId] = useState('')
  const [groupBy, setGroupBy] = useState<'month,day' | 'method'>('month,day')
  const [open, setOpen] = useState<Set<string>>(new Set())

  const today = todayIso()
  const range =
    period === 'all'
      ? {}
      : period === 'today'
        ? { dateFrom: today, dateTo: today }
        : period === 'week'
          ? { dateFrom: weekStart(today), dateTo: today }
          : { dateFrom: monthStart(today), dateTo: today }

  const q = usePaymentGroups(groupBy, { branchId: register.branch_id, methodId: methodId || undefined, ...range })

  const toggle = (k: string) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(k)) n.delete(k)
      else n.add(k)
      return n
    })

  const tree = q.data ? buildTree(q.data) : []
  const totalReceived = tree.reduce((s, n) => s + n.received, 0n)
  const totalCredit = tree.reduce((s, n) => s + n.credit, 0n)

  const renderNode = (n: PayNode, depth: number) => {
    const expandable = n.children.length > 0
    const isOpen = open.has(n.key)
    const pad = depth === 0 ? 'pl-3' : 'pl-9'
    return (
      <tbody key={n.key}>
        <tr className={depth === 0 ? 'bg-paper/60' : undefined}>
          <th scope="row" className={`${TD} ${pad} text-left font-normal`}>
            {expandable ? (
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggle(n.key)}
                className="inline-flex min-h-8 items-center gap-1.5 font-medium text-ink hover:text-coat"
              >
                <IconChevronRight size={16} className={`text-muted transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                <span>{n.label}</span>
              </button>
            ) : (
              <span className="font-medium text-ink">{n.label}</span>
            )}
          </th>
          <td className={`${TD} ${NUM} text-muted`}>{n.count}</td>
          <td className={`${TD} ${NUM} font-semibold text-ink`}>{formatMoney(n.received)}</td>
          <td className={`${TD} ${NUM} text-muted`}>{n.credit > 0n ? formatMoney(n.credit) : '—'}</td>
        </tr>
        {expandable && isOpen && n.children.map((c) => renderNode(c, depth + 1))}
      </tbody>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <Segmented legend="Davr" name="pos-pay-period" options={PERIODS} value={period} onChange={setPeriod} />
        <Segmented
          legend="Guruhlash"
          name="pos-pay-group"
          value={groupBy}
          onChange={setGroupBy}
          options={[
            { id: 'month,day', label: 'Oy → Kun' },
            { id: 'method', label: "To'lov usuli" },
          ]}
        />
        <Select
          label="To'lov turi"
          value={methodId}
          onChange={setMethodId}
          options={[
            { value: '', label: 'Hammasi' },
            ...register.methods.map((m) => ({ value: m.id, label: m.name })),
          ]}
          className="w-44"
        />
      </div>

      {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
      {q.isPending && <SkeletonRows rows={6} />}
      {q.data && tree.length === 0 && (
        <EmptyState icon={<IconWallet size={22} />} title="To'lov topilmadi" hint="Tanlangan davrda to'lovlar yo'q." />
      )}
      {tree.length > 0 && (
        <ScrollArea className={WRAP}>
          <table className={TABLE}>
            <thead>
              <tr>
                <th scope="col" className={TH}>Sana / Usul</th>
                <th scope="col" className={`${TH} ${NUM}`}>Soni</th>
                <th scope="col" className={`${TH} ${NUM}`}>Tushum</th>
                <th scope="col" className={`${TH} ${NUM}`}>Nasiya</th>
              </tr>
            </thead>
            {tree.map((n) => renderNode(n, 0))}
            <tfoot>
              <tr>
                <th scope="row" className={`${TD} text-left font-semibold`}>Jami</th>
                <td className={TD} />
                <td className={`${TD} ${NUM} font-semibold text-ink`}>{formatMoney(totalReceived)}</td>
                <td className={`${TD} ${NUM} font-semibold text-muted`}>{totalCredit > 0n ? formatMoney(totalCredit) : '—'}</td>
              </tr>
            </tfoot>
          </table>
        </ScrollArea>
      )}
    </div>
  )
}
