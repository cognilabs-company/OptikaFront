import { type ReactNode, useEffect } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { type TgJob, type TgJobMove, useTgJob, useTgMoveJob } from '@/api/tg'
import { IconChevronLeft } from '@/components/icons'
import { Badge, Button, Card, CardHeader, ErrorState, SkeletonRows } from '@/components/ui'
import { JOB_TONE } from '@/features/workshop/labels'
import { todayIso } from '@/lib/dates'
import { formatDiopter, formatQty } from '@/lib/format'
import { toast } from '@/lib/toast'

import { askConfirm, haptic, hasBackButton, showBackButton } from './telegram'
import { TgScreen } from './TgScreen'
import { useTgPerson } from './useTgPerson'

const EYE_LABEL: Record<string, string> = { OD: "OD (o'ng)", OS: 'OS (chap)' }

export function TgJobPage() {
  const { id = '' } = useParams()
  const me = useTgPerson()
  const job = useTgJob(id)
  const navigate = useNavigate()
  const fromList = (useLocation().state as { fromList?: boolean } | null)?.fromList === true

  useEffect(
    // back to the list as it was (tab and scroll); opened directly: there is nothing behind, go to the list
    () => showBackButton(() => void (fromList ? navigate(-1) : navigate('/tg-staff', { replace: true }))),
    [fromList, navigate],
  )

  if (!me.is_master) return <Navigate to="/tg-staff" replace />

  return (
    <TgScreen
      title={job.data?.number ?? 'Ish'}
      subtitle={job.data && `Buyurtma ${job.data.order_number}`}
      refreshing={job.isFetching}
      onRefresh={() => void job.refetch()}
    >
      {!hasBackButton() && (
        <Button
          variant="secondary"
          className="h-11 self-start"
          icon={<IconChevronLeft size={18} />}
          onClick={() => void navigate('/tg-staff')}
        >
          Ro'yxatga
        </Button>
      )}
      {job.isPending ? (
        <SkeletonRows rows={6} />
      ) : job.data && !job.isError ? (
        <JobDetails job={job.data} />
      ) : (
        <ErrorState message={errorMessage(job.error)} onRetry={() => void job.refetch()} />
      )}
    </TgScreen>
  )
}

function JobDetails({ job }: { job: TgJob }) {
  const late = job.due_date !== null && job.due_date < todayIso()
  return (
    <>
      <Card className="flex flex-col gap-3 p-4">
        <div>
          <Badge tone={JOB_TONE[job.status]} dot={false}>
            {job.status_label}
          </Badge>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <Fact label="Muddat">
            <span className={`tabular-nums ${late ? 'font-semibold text-danger' : ''}`}>{job.due_label}</span>
          </Fact>
          <Fact label="Mijoz">{job.customer_name ?? 'Mijozsiz'}</Fact>
          <Fact label="Filial">{job.branch_name}</Fact>
          <Fact label="Usta">{job.is_mine ? 'Siz' : (job.master_name ?? 'Hali olinmagan')}</Fact>
        </dl>
      </Card>

      {job.note && (
        <Card>
          <CardHeader title="Izoh" />
          <p className="px-4 py-3 text-sm break-words whitespace-pre-line text-ink">{job.note}</p>
        </Card>
      )}

      {job.rx.length > 0 && <Rx rows={job.rx} />}

      <Card>
        <CardHeader title="Tovarlar" />
        <ul className="divide-y divide-line-soft">
          {job.lines.map((l, i) => (
            <li key={i} className="flex items-start gap-3 px-4 py-3 text-sm">
              <span className="min-w-0 flex-1 break-words text-ink">
                {l.name}
                {l.eye && <span className="mt-0.5 block text-xs text-muted">{EYE_LABEL[l.eye] ?? l.eye}</span>}
              </span>
              <span className="shrink-0 font-medium text-ink tabular-nums">{formatQty(l.qty)} ta</span>
            </li>
          ))}
        </ul>
      </Card>

      {job.moves.length > 0 && <Moves job={job} />}
    </>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words text-ink">{children}</dd>
    </>
  )
}

function Rx({ rows }: { rows: TgJob['rx'] }) {
  return (
    <Card>
      <CardHeader title="Retsept" />
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="border-b border-line-soft text-xs text-muted">
            <th scope="col" className="py-2 pl-4 text-left font-medium">
              Ko'z
            </th>
            {['SPH', 'CYL', 'AX', 'ADD', 'PD'].map((h) => (
              <th key={h} scope="col" className="px-1 py-2 text-right font-medium last:pr-4">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line-soft">
          {rows.map((r) => (
            <tr key={r.eye}>
              <th scope="row" className="py-3 pl-4 text-left font-semibold text-ink">
                {r.eye}
                <span className="block text-xs font-normal text-muted">
                  {r.eye === 'OD' ? "o'ng" : r.eye === 'OS' ? 'chap' : ''}
                </span>
              </th>
              {[
                formatDiopter(r.sph),
                formatDiopter(r.cyl),
                r.axis === null ? '—' : String(r.axis),
                formatDiopter(r.add_power),
                r.pd_far === null ? '—' : formatQty(r.pd_far),
              ].map((v, i) => (
                <td key={i} className="px-1 py-3 text-right font-medium whitespace-nowrap text-ink last:pr-4">
                  {v}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

/** Only the moves the server allows this master now. The first is the main step, the rest are side ways. */
function Moves({ job }: { job: TgJob }) {
  const move = useTgMoveJob(job.id)

  const press = async (m: TgJobMove) => {
    haptic('press')
    if (m.status === 'ready') {
      const ok = await askConfirm(`${job.number} tayyormi?`, 'Kassaga ish tayyor degan xabar ketadi.', 'Ha, tayyor')
      if (!ok) return
    }
    move.mutate(m.status, {
      onSuccess: ({ message }) => {
        haptic('success')
        toast.success(message)
      },
      onError: (err) => {
        haptic('error')
        toast.error(errorMessage(err))
      },
    })
  }

  const main = job.moves.find((m) => m.status === 'ready') ?? job.moves[0]
  const rest = job.moves.filter((m) => m !== main)
  const button = (m: TgJobMove, primary: boolean) => (
    <Button
      key={m.status}
      variant={primary ? 'primary' : 'secondary'}
      size="lg"
      className="flex-1 px-3!"
      disabled={move.isPending}
      loading={move.isPending && move.variables === m.status}
      onClick={() => void press(m)}
    >
      {m.label}
    </Button>
  )
  return (
    <>
      {rest.length > 0 && <div aria-hidden="true" className="h-10 shrink-0" />}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[var(--tg-safe-area-inset-bottom,0px)]">
        <div className="mx-auto flex max-w-xl flex-col gap-2 p-3">
          {main && <div className="flex">{button(main, true)}</div>}
          {rest.length > 0 && <div className="flex flex-wrap gap-2">{rest.map((m) => button(m, false))}</div>}
        </div>
      </div>
    </>
  )
}
