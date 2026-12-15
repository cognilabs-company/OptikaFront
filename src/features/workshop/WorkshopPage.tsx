import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import {
  type Job,
  JOB_STATUSES,
  type JobStatus,
  useActiveJobs,
  useClosedJobs,
  useMasters,
  useSetJobStatus,
} from '@/api/workshop'
import { Select } from '@/components/Select'
import { IconWrench } from '@/components/icons'
import { Alert, Button, Card, EmptyState, ErrorState, PageHeader, SkeletonRows } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, useSetParams } from '@/lib/urlParams'

import { JobCard } from './JobCard'
import { JobModal } from './JobModal'
import { confirmMove } from './confirmMove'
import { JOB_LABEL, JOB_TONE } from './labels'
import { Badge } from '@/components/ui'
import { ScrollArea } from '@/components/ScrollArea'

const CLOSED_STEP = 20
const ALL = 'all'

/** The workshop board: one column per status, scrolls sideways; delivered/cancelled load a page at a time. */
export function WorkshopPage() {
  const me = useMe().data
  const { branch, branches } = useCurrentBranch()
  const [branchParam, setBranchParam] = useChoiceParam<string>('branch', [ALL, ...branches.map((b) => b.id)], '')
  const branchId = branchParam === ALL ? '' : branchParam || branch?.id || ''
  const [params] = useSearchParams()
  const setParams = useSetParams()
  const masterId = params.get('master') ?? ''
  const setMasterId = (v: string) => setParams({ master: v })
  const [status, setStatus] = useChoiceParam<JobStatus | ''>('status', JOB_STATUSES, '')
  const masters = useMasters(branchId)
  const master = masters.data?.some((m) => m.id === masterId) ? masterId : ''
  const filter = { branchId, masterId: master }

  const showActive = status === '' || (status !== 'delivered' && status !== 'cancelled')
  const active = useActiveJobs(filter, showActive)
  const [closedLimit, setClosedLimit] = useState(CLOSED_STEP)
  const delivered = useClosedJobs(filter, 'delivered', closedLimit, status === '' || status === 'delivered')
  const cancelled = useClosedJobs(filter, 'cancelled', closedLimit, status === '' || status === 'cancelled')
  const set = useSetJobStatus()
  const [openId, setOpenId] = useState<string | null>(null)

  const canUpdate = hasPerm(me, 'workshop.update')
  const columns = status ? [status] : JOB_STATUSES
  const jobsOf = (s: JobStatus): Job[] =>
    s === 'delivered' ? (delivered.data?.items ?? []) : s === 'cancelled' ? (cancelled.data?.items ?? []) : (active.data?.items.filter((j) => j.status === s) ?? [])
  const queryOf = (s: JobStatus) => (s === 'delivered' ? delivered : s === 'cancelled' ? cancelled : active)
  const all = [...(active.data?.items ?? []), ...(delivered.data?.items ?? []), ...(cancelled.data?.items ?? [])]
  const openJob = all.find((j) => j.id === openId)
  const masterName = (id: string | null) => (id ? masters.data?.find((m) => m.id === id)?.full_name : undefined)

  const move = async (job: Job, to: JobStatus) => {
    if (await confirmMove(to, job.number)) set.mutate({ id: job.id, body: { status: to } })
  }

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <PageHeader title="Ustaxona" subtitle="Ko'zoynak yig'ish ishlari: holatma-holat" />
      <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <Select
          label="Filial"
          className="w-full sm:w-56"
          value={branchParam === ALL ? ALL : branchId}
          onChange={(v) => {
            setBranchParam(v)
            setMasterId('')
          }}
          options={[{ value: ALL, label: 'Barcha filiallar' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]}
        />
        <Select
          label="Usta"
          className="w-full sm:w-56"
          value={master}
          onChange={setMasterId}
          options={[{ value: '', label: 'Hammasi' }, ...(masters.data ?? []).map((m) => ({ value: m.id, label: m.full_name }))]}
        />
        <Select
          label="Holat"
          className="w-full sm:w-52"
          value={status}
          onChange={(v) => setStatus(v as JobStatus | '')}
          options={[{ value: '', label: 'Hammasi' }, ...JOB_STATUSES.map((s) => ({ value: s, label: JOB_LABEL[s] }))]}
        />
      </Card>
      {set.error && <Alert>{errorMessage(set.error)}</Alert>}

      <ScrollArea className="-mx-4 overflow-x-auto sm:-mx-6"><div className="px-4 pb-3 sm:px-6">
        <div className="flex items-start gap-3">
          {columns.map((s) => {
            const q = queryOf(s)
            const jobs = jobsOf(s)
            const closed = s === 'delivered' || s === 'cancelled'
            const total = closed ? (q.data?.total ?? 0) : jobs.length
            return (
              <section
                key={s}
                aria-labelledby={`col-${s}`}
                className={`flex shrink-0 flex-col gap-3 rounded-lg border border-line bg-paper p-3 ${status ? 'w-full max-w-xl' : 'w-[17.5rem] sm:w-80'}`}
              >
                <h2 id={`col-${s}`} className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
                  <Badge tone={JOB_TONE[s]}>{JOB_LABEL[s]}</Badge>
                  <span className="tabular-nums text-muted">{q.isPending ? '…' : total}</span>
                </h2>
                {q.isError && <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />}
                {q.isPending && <SkeletonRows rows={2} />}
                {q.data && jobs.length === 0 && (
                  <EmptyState compact icon={<IconWrench size={18} />} title="Ish yo'q" />
                )}
                {jobs.length > 0 && (
                  <ul className="flex flex-col gap-3">
                    {jobs.map((j) => (
                      <JobCard
                        key={j.id}
                        job={j}
                        masterName={masterName(j.master_id)}
                        canUpdate={canUpdate}
                        busy={set.isPending}
                        showBranch={!branchId}
                        onOpen={() => setOpenId(j.id)}
                        onMove={(to) => void move(j, to)}
                      />
                    ))}
                  </ul>
                )}
                {closed && q.data && q.data.total > jobs.length && (
                  <Button variant="secondary" onClick={() => setClosedLimit((l) => l + CLOSED_STEP)}>
                    Yana ko'rsatish ({jobs.length} / {q.data.total})
                  </Button>
                )}
              </section>
            )
          })}
        </div>
      </div></ScrollArea>

      {openJob && (
        <JobModal job={openJob} canUpdate={canUpdate} canOrder={hasPerm(me, 'pos.sell')} onClose={() => setOpenId(null)} />
      )}
    </div>
  )
}
