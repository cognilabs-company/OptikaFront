import { Link, Navigate, useSearchParams } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { sellCards, type TgJobRow, type TgScope, useTgJobs, useTgMe } from '@/api/tg'
import { IconCalendar, IconChevronRight, IconGlasses } from '@/components/icons'
import { Badge, Button, EmptyState, ErrorState, SkeletonRows } from '@/components/ui'
import { JOB_TONE } from '@/features/workshop/labels'

import { TgBalancePage } from './TgBalancePage'
import { TgScreen } from './TgScreen'
import { inManyBranches, useTgPerson } from './useTgPerson'

interface Tab {
  scope: TgScope
  label: string
  empty: string
}
const MY_JOBS: Tab = { scope: 'my', label: 'Mening ishlarim', empty: "Bo'sh ishlardan birini olishingiz mumkin." }
const TABS: readonly Tab[] = [
  MY_JOBS,
  { scope: 'ready', label: 'Tayyor', empty: 'Tayyor qilib, mijoz kutayotgan ishlar shu yerda turadi.' },
  { scope: 'free', label: "Bo'sh ishlar", empty: 'Yangi ish kelsa, bot xabar beradi.' },
]

export function TgHomePage() {
  const me = useTgPerson()
  if (me.is_master) return <TgJobs />
  return sellCards(me).length > 0 ? <Navigate to="/tg-staff/pos" replace /> : <TgBalancePage />
}

function TgJobs() {
  const me = useTgPerson()
  const { refetch: refetchMe } = useTgMe()
  const [params] = useSearchParams()
  const tab = TABS.find((t) => t.scope === params.get('tab')) ?? MY_JOBS
  const jobs = useTgJobs(tab.scope)
  const refresh = () => {
    void jobs.refetch()
    void refetchMe()
  }

  return (
    <TgScreen
      title={me.name}
      subtitle={me.cards.map((c) => c.branch_name).join(', ')}
      refreshing={jobs.isFetching && !jobs.isFetchingNextPage}
      onRefresh={refresh}
    >
      <nav aria-label="Ishlar ro'yxati" className="flex rounded-lg border border-line bg-surface p-1">
        {TABS.map((t) => {
          const on = t.scope === tab.scope
          return (
            <Link
              key={t.scope}
              to={t.scope === 'my' ? '/tg-staff' : `/tg-staff?tab=${t.scope}`}
              replace
              aria-current={on ? 'page' : undefined}
              className={`flex h-11 flex-auto items-center justify-center gap-1 rounded-md px-1 text-sm font-semibold whitespace-nowrap transition-colors ${on ? 'bg-coat text-on-coat shadow-card' : 'text-muted'}`}
            >
              {t.label}
              {t.scope === 'ready' && me.ready_count > 0 && <span className="tabular-nums">({me.ready_count})</span>}
            </Link>
          )
        })}
      </nav>

      {jobs.isPending ? (
        <SkeletonRows rows={5} />
      ) : !jobs.data ? (
        <ErrorState message={errorMessage(jobs.error)} onRetry={() => void jobs.refetch()} />
      ) : jobs.data.length === 0 ? (
        <EmptyState icon={<IconGlasses size={22} />} title="Hozir ish yo'q" hint={tab.empty} />
      ) : (
        <>
          <ul className="flex flex-col gap-2.5">
            {jobs.data.map((j) => (
              <JobRow key={j.id} job={j} branch={inManyBranches(me)} />
            ))}
          </ul>
          {jobs.hasNextPage && (
            <Button
              variant="secondary"
              size="lg"
              loading={jobs.isFetchingNextPage}
              onClick={() => void jobs.fetchNextPage()}
            >
              Yana yuklash
            </Button>
          )}
        </>
      )}
    </TgScreen>
  )
}

function JobRow({ job, branch }: { job: TgJobRow; branch: boolean }) {
  return (
    <li>
      <Link
        to={`/tg-staff/jobs/${job.id}`}
        state={{ fromList: true }}
        className="flex items-center gap-2 rounded-lg border border-line bg-surface p-3.5 shadow-card transition-colors active:bg-line-soft"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="font-semibold text-ink tabular-nums">{job.number}</span>
            <Badge tone={JOB_TONE[job.status]} dot={false}>
              {job.status_label}
            </Badge>
          </span>
          <span className="truncate text-sm text-ink">{job.customer_name ?? 'Mijozsiz'}</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className={`flex items-center gap-1 tabular-nums ${job.overdue ? 'font-semibold text-danger' : ''}`}>
              <IconCalendar size={14} />
              <span className="sr-only">Muddat:</span>
              {job.due_label}
            </span>
            {branch && <span className="truncate">{job.branch_name}</span>}
          </span>
        </span>
        <IconChevronRight size={18} className="shrink-0 text-muted" />
      </Link>
    </li>
  )
}
