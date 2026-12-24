import { useState } from 'react'

import { errorMessage } from '@/api/errors'
import { type OrderFilter, type OrderGroup, useOrderGroups } from '@/api/pos'
import { ScrollArea } from '@/components/ScrollArea'
import { IconChevronRight, IconReceipt } from '@/components/icons'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { formatDate, formatMoney, formatMonth } from '@/lib/format'
import { toTiyin } from '@/lib/money'

interface TreeNode {
  key: string
  type: string
  id: string | null
  label: string
  count: number
  returns: number
  amount: bigint
  debt: bigint | null
  children: TreeNode[]
}

function formatGroupLabel(type: string, label: string | null, id: string | null): string {
  if (id === null || !label) return 'Belgilanmagan'
  if (type === 'day') return formatDate(label)
  if (type === 'month') return formatMonth(label)
  return label
}

function buildGroupTree(rows: OrderGroup[]): TreeNode[] {
  const roots: TreeNode[] = []
  for (const r of rows) {
    let list = roots
    let path = ''
    for (let i = 0; i < r.keys.length; i++) {
      const k = r.keys[i]!
      path = `${path}/${k.type}:${k.id ?? 'null'}`
      let node = list.find((n) => n.key === path)
      if (!node) {
        node = {
          key: path,
          type: k.type,
          id: k.id,
          label: formatGroupLabel(k.type, k.label, k.id),
          count: 0,
          returns: 0,
          amount: 0n,
          debt: r.debt === null ? null : 0n,
          children: [],
        }
        list.push(node)
      }
      node.count += r.count
      node.returns += r.returns
      node.amount += toTiyin(r.amount)
      if (node.debt !== null && r.debt !== null) node.debt += toTiyin(r.debt)
      list = node.children
    }
  }
  return roots
}

/** Expandable summary tree for OrdersView (Oy → Kun, Shifokor, Usta, To'lov usuli). */
export function OrdersGroupedView({
  groupBy,
  filter,
  onPickGroup,
}: {
  groupBy: string
  filter: Omit<OrderFilter, 'offset'>
  onPickGroup: (node: { type: string; id: string | null; label: string }) => void
}) {
  const q = useOrderGroups(groupBy, filter)
  const [open, setOpen] = useState<Set<string>>(new Set())

  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  if (q.isPending) return <SkeletonRows rows={6} />
  const tree = buildGroupTree(q.data)
  if (tree.length === 0) {
    return (
      <EmptyState
        icon={<IconReceipt size={22} />}
        title="Bu filtrlar bo'yicha yakunlangan buyurtma yo'q"
        hint="Davr yoki filtrlarni o'zgartirib ko'ring."
      />
    )
  }

  const toggle = (k: string) =>
    setOpen((s) => {
      const next = new Set(s)
      if (next.has(k)) next.delete(k)
      else next.add(k)
      return next
    })

  const renderNode = (n: TreeNode, depth: number) => {
    const expandable = n.children.length > 0
    const isOpen = open.has(n.key)
    const pad = depth === 0 ? 'pl-3' : depth === 1 ? 'pl-8' : 'pl-14'
    return (
      <tbody key={n.key}>
        <tr className={depth === 0 ? 'bg-paper/60' : undefined}>
          <th scope="row" className={`${TD} ${pad} text-left font-normal`}>
            <div className="flex items-center gap-1.5">
              {expandable ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggle(n.key)}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-sm font-medium text-ink hover:text-coat focus-visible:outline-2 focus-visible:outline-coat"
                >
                  <IconChevronRight
                    size={16}
                    className={`shrink-0 text-muted transition-transform ${isOpen ? 'rotate-90' : ''}`}
                  />
                  <span>{n.label}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onPickGroup({ type: n.type, id: n.id, label: n.label })}
                  className="inline-flex min-h-8 items-center rounded-sm pl-5 font-medium text-coat hover:underline focus-visible:outline-2 focus-visible:outline-coat"
                >
                  {n.label}
                </button>
              )}
            </div>
          </th>
          <td className={`${TD} ${NUM} text-muted`}>{n.count}</td>
          <td className={`${TD} ${NUM} font-semibold text-ink`}>{formatMoney(n.amount)}</td>
        </tr>
        {expandable && isOpen && n.children.map((c) => renderNode(c, depth + 1))}
      </tbody>
    )
  }

  return (
    <ScrollArea className={WRAP}>
      <table className={`${TABLE} min-w-0!`}>
        <thead>
          <tr>
            <th scope="col" className={TH}>Guruh</th>
            <th scope="col" className={`${TH} ${NUM}`}>Soni</th>
            <th scope="col" className={`${TH} ${NUM}`}>Summa</th>
          </tr>
        </thead>
        {tree.map((n) => renderNode(n, 0))}
      </table>
    </ScrollArea>
  )
}
