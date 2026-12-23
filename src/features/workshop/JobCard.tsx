import { useBranches } from '@/api/branches'
import { type Job, JOB_FLOW, type JobStatus } from '@/api/workshop'
import { Badge, Button } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { formatDate, formatMoney, formatQty } from '@/lib/format'

import { amountDue, JOB_ACTION, isOverdue } from './labels'

const SHOWN_LINES = 3 // the rest is in the detail

/**
 * One job on the board. Big tap targets (the master works on a tablet or a phone): the whole header opens the
 * detail, and the allowed moves are buttons right on the card. Overdue jobs are red and say so in words.
 */
export function JobCard({
  job,
  masterName,
  canUpdate,
  canDeliver = false,
  busy,
  showBranch,
  onOpen,
  onMove,
}: {
  job: Job
  masterName: string | undefined
  canUpdate: boolean
  canDeliver?: boolean
  busy: boolean
  showBranch: boolean
  onOpen: () => void
  onMove: (to: JobStatus) => void
}) {
  const branches = useBranches().data
  const overdue = isOverdue(job.status, job.due_date, todayIso())
  const due = amountDue(job)
  const lines = job.lines ?? []
  const moves = JOB_FLOW[job.status]
  const canWorkHere = canUpdate && job.can_work
  const deliverOnly = !canWorkHere && job.status === 'ready' && (canUpdate || canDeliver)
  const lockedByOther = !job.can_work && moves.length > 0 && job.master_id !== null

  return (
    <li
      className={`flex flex-col gap-3 rounded-lg border bg-surface p-4 ${overdue ? 'border-danger-line bg-danger-soft' : 'border-line'}`}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex flex-col gap-1.5 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-coat"
      >
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-base font-semibold text-ink">{job.number}</span>
          {overdue && <Badge tone="danger">Kechikmoqda</Badge>}
        </span>
        {(job.customer_name || job.order_number) && (
          <span className="text-sm text-ink">
            {job.customer_name ?? 'Mijozsiz'}
            {job.order_number && <span className="text-xs text-muted tabular-nums"> · {job.order_number}</span>}
          </span>
        )}
        {lines.length > 0 && (
          <span className="flex flex-col gap-0.5 text-xs text-ink">
            {lines.slice(0, SHOWN_LINES).map((l, i) => (
              <span key={i} className="line-clamp-2 break-words">
                {l.eye && <span className="font-semibold">{l.eye} </span>}
                {l.name}
                {Number(l.qty) !== 1 && <span className="tabular-nums"> × {formatQty(l.qty)}</span>}
              </span>
            ))}
            {lines.length > SHOWN_LINES && (
              <span className="text-muted">yana {lines.length - SHOWN_LINES} ta tovar</span>
            )}
          </span>
        )}
        <span className="text-xs text-muted">
          {job.due_date ? `Muddat: ${formatDate(job.due_date)}` : "Muddat belgilanmagan"}
        </span>
        <span className="text-xs text-muted">Usta: {masterName ?? 'tayinlanmagan'}</span>
        {showBranch && <span className="text-xs text-muted">{branches?.find((b) => b.id === job.branch_id)?.name}</span>}
        {due && (
          <span className="mt-0.5">
            <Badge tone="warn">Qoldiq: {formatMoney(due)}</Badge>
          </span>
        )}
        {job.note && <span className="line-clamp-2 text-xs text-ink">{job.note}</span>}
      </button>
      {lockedByOther && (
        <Badge tone="neutral">{masterName ? `${masterName} olgan` : 'Boshqa usta olgan'}</Badge>
      )}
      {canWorkHere && moves.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {moves.map((to, i) => (
            <Button
              key={to}
              size="md"
              variant={i === 0 ? 'primary' : to === 'cancelled' ? 'danger' : 'secondary'}
              disabled={busy}
              onClick={() => onMove(to)}
            >
              {JOB_ACTION[to]}
            </Button>
          ))}
        </div>
      )}
      {deliverOnly && (
        <div className="flex flex-wrap gap-2">
          <Button size="md" variant="primary" disabled={busy} onClick={() => onMove('delivered')}>
            {JOB_ACTION.delivered}
          </Button>
        </div>
      )}
    </li>
  )
}
