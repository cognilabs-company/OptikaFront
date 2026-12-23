import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage, httpStatus } from '@/api/errors'
import {
  type Job,
  JOB_STATUSES,
  type JobStatus,
  useActiveJobs,
  useClosedJobs,
  useMasters,
  useSetJobStatus,
} from '@/api/workshop'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { IconInfo, IconSearch, IconWrench } from '@/components/icons'
import { Alert, Badge, Button, Card, EmptyState, ErrorState, FIELD, LABEL, PageHeader, SkeletonRows } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { hasPerm } from '@/lib/permissions'
import { toast } from '@/lib/toast'
import { useChoiceParam, useSearchParam, useSetParams } from '@/lib/urlParams'

import { JobCard } from './JobCard'
import { JobModal } from './JobModal'
import { useConfirmMove } from './confirmMove'
import { JOB_LABEL, JOB_TONE } from './labels'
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
  const [text, q, setQ] = useSearchParam('q')
  const [guideOpen, setGuideOpen] = useState(false)
  const masters = useMasters(branchId)
  const master = masters.data?.some((m) => m.id === masterId) ? masterId : ''
  const filter = { branchId, masterId: master, q }

  const showActive = status === '' || (status !== 'delivered' && status !== 'cancelled')
  const active = useActiveJobs(filter, showActive)
  const [closedLimit, setClosedLimit] = useState(CLOSED_STEP)
  const delivered = useClosedJobs(filter, 'delivered', closedLimit, status === '' || status === 'delivered')
  const cancelled = useClosedJobs(filter, 'cancelled', closedLimit, status === '' || status === 'cancelled')
  const set = useSetJobStatus()
  const confirmMove = useConfirmMove()
  const [openId, setOpenId] = useState<string | null>(null)

  const canUpdate = hasPerm(me, 'workshop.update')
  const canDeliver = hasPerm(me, 'workshop.deliver')
  const canManageMaster = hasPerm(me, 'pos.order.edit')
  const myEmployeeId = me?.employee_id ?? null
  const isMyMasterInList = Boolean(myEmployeeId) && (masters.data?.some((m) => m.id === myEmployeeId) ?? false)
  const columns = status ? [status] : JOB_STATUSES
  const jobsOf = (s: JobStatus): Job[] =>
    s === 'delivered' ? (delivered.data?.items ?? []) : s === 'cancelled' ? (cancelled.data?.items ?? []) : (active.data?.items.filter((j) => j.status === s) ?? [])
  const queryOf = (s: JobStatus) => (s === 'delivered' ? delivered : s === 'cancelled' ? cancelled : active)
  const all = [...(active.data?.items ?? []), ...(delivered.data?.items ?? []), ...(cancelled.data?.items ?? [])]
  const openJob = all.find((j) => j.id === openId)
  const masterName = (id: string | null) => (id ? masters.data?.find((m) => m.id === id)?.full_name : undefined)

  const move = async (job: Job, to: JobStatus) => {
    const autoClaim = to === 'in_progress' && !job.master_id && !canManageMaster
    if (!autoClaim && (to === 'in_progress' || to === 'ready') && !job.master_id) {
      setOpenId(job.id)
      return
    }
    if (!(await confirmMove(to, job))) return
    set.mutate(
      { id: job.id, body: { status: to } },
      {
        onError: (err) => {
          if (httpStatus(err) === 409) toast.warning(errorMessage(err))
        },
      },
    )
  }

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <PageHeader
        title="Ustaxona"
        subtitle="Ko'zoynak yig'ish ishlari: holatma-holat"
        actions={
          <Button variant="secondary" icon={<IconInfo size={16} />} onClick={() => setGuideOpen(true)}>
            Qanday ishlaydi?
          </Button>
        }
      />
      <Card as="div" className="flex flex-wrap items-end gap-x-4 gap-y-3 p-4">
        <div className="flex w-full min-w-52 flex-col gap-1.5 sm:w-64">
          <label htmlFor="workshop-q" className={LABEL}>
            Qidiruv
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id="workshop-q"
              type="search"
              value={text}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Ish, buyurtma, mijoz…"
              className={`${FIELD} pl-9`}
              autoComplete="off"
            />
          </div>
        </div>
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
        {isMyMasterInList && myEmployeeId && (
          <Button
            variant={master === myEmployeeId ? 'primary' : 'secondary'}
            onClick={() => setMasterId(master === myEmployeeId ? '' : myEmployeeId)}
            aria-pressed={master === myEmployeeId}
          >
            Mening ishlarim
          </Button>
        )}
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
                        masterName={j.master_name ?? masterName(j.master_id)}
                        canUpdate={canUpdate}
                        canDeliver={canDeliver}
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
        <JobModal
          job={openJob}
          canUpdate={canUpdate}
          canDeliver={canDeliver}
          canManageMaster={canManageMaster}
          onClose={() => setOpenId(null)}
        />
      )}
      <Modal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        title="Ustaxona bo'limi qanday ishlaydi?"
        size="md"
        footer={
          <Button onClick={() => setGuideOpen(false)}>
            Tushunarli
          </Button>
        }
      >
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-ink">
          <li><strong>Kassir</strong> ramka va ko'zoynak linzasini sotadi (yoki depozit oladi).</li>
          <li>Chekda ko'zoynak linzasi yoki ustaxona ishi bo'lsa, ish avtomatik <strong>Yangi</strong> ustuniga tushadi.</li>
          <li><strong>Usta</strong> ishni tanlab <strong>Ishga olish</strong> tugmasini bosadi (retsept ish ichida ko'rinadi).</li>
          <li>Tayyor bo'lgach <strong>Tayyor</strong> ni bosadi — mijozga xabar navbatga qo'yiladi.</li>
          <li>Mijoz qolgan pulni kassada to'lagach, <strong>Topshirildi</strong> bosiladi va ish yopiladi.</li>
        </ol>
      </Modal>
    </div>
  )
}
