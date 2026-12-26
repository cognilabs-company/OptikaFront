import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { EXAMS_PAGE, useExams } from '@/api/exams'
import type { ExamStatus } from '@/api/types'
import { Pager } from '@/components/Pager'
import { TABLE, TD, TH, WRAP } from '@/components/table'
import { Select } from '@/components/Select'
import { IconEye, IconPlus, IconSearch } from '@/components/icons'
import { Badge, Card, EmptyState, ErrorState, FIELD, LABEL, PageHeader, SkeletonRows } from '@/components/ui'
import { useBranchSubtitle, useCurrentBranch } from '@/lib/currentBranch'
import { formatDateTimeShort } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, usePaging, useSearchParam } from '@/lib/urlParams'

import { EXAM_STATUS, EXAM_STATUS_TONE } from './labels'
import { ScrollArea } from '@/components/ScrollArea'
import { formatPhone } from '@/lib/phone'

const STATUSES = Object.keys(EXAM_STATUS) as ExamStatus[]

/** Eye exams of the branch: find one (number, customer, phone), open it, or start a new one. */
export function ExamsPage() {
  const me = useMe().data
  const { branch, branches, shownIds } = useCurrentBranch()
  const subtitle = useBranchSubtitle()
  const showBranch = shownIds.length > 1
  const [text, q, setText] = useSearchParam('q')
  const [status, setStatus] = useChoiceParam<ExamStatus | ''>('status', STATUSES, '')
  const [offset, setOffset] = usePaging()
  const list = useExams({ branchIds: shownIds, q, status, offset })
  if (!branch) return null
  const page = list.data

  const empty = q || status ? "Bunday ko'rik topilmadi" : "Hali ko'rik yo'q"

  return (
    <div className="flex flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        title="Ko'riklar"
        subtitle={subtitle}
        actions={
          hasPerm(me, 'exam.manage') && (
            <Link
              to="/exams/new"
              className="inline-flex h-10 items-center gap-2 rounded-md bg-coat px-4 text-sm font-medium text-on-coat hover:bg-coat-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
            >
              <IconPlus size={16} />
              Yangi ko'rik
            </Link>
          )
        }
      />
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div className="flex min-w-64 flex-1 flex-col gap-1.5">
          <label htmlFor="exam-q" className={LABEL}>
            Qidirish: raqam, mijoz yoki telefon
          </label>
          <div className="relative">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              id="exam-q"
              name="q"
              type="search"
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoComplete="off"
              spellCheck={false}
              className={`${FIELD} pl-9`}
            />
          </div>
        </div>
        <div className="w-full sm:w-56">
          <Select
            id="exam-status"
            label="Holat"
            value={status}
            onChange={(v) => setStatus(v as ExamStatus | '')}
            options={[{ value: '', label: 'Hammasi' }, ...STATUSES.map((s) => ({ value: s, label: EXAM_STATUS[s] }))]}
          />
        </div>
      </Card>
      {list.isError && <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />}
      {list.isPending && <SkeletonRows />}
      {page && page.items.length === 0 && (
        <EmptyState
          icon={<IconEye size={22} />}
          title={empty}
          hint={q || status ? "Qidiruv yoki holat filtrini o'zgartirib ko'ring." : "Yangi ko'rik qo'shilgach shu yerda ko'rinadi."}
        />
      )}
      {page && page.items.length > 0 && (
        <ScrollArea
          className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`}
          aria-busy={list.isPlaceholderData || undefined}
        >
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Raqam</th>
                <th className={TH}>Sana</th>
                {showBranch && <th className={TH}>Filial</th>}
                <th className={TH}>Mijoz</th>
                <th className={TH}>Shifokor</th>
                <th className={TH}>Optometrist</th>
                <th className={TH}>Holat</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((e) => (
                <tr key={e.id}>
                  <td className={TD}>
                    <Link to={`/exams/${e.id}`} className="font-medium whitespace-nowrap text-coat hover:underline">
                      {e.number}
                    </Link>
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>{formatDateTimeShort(e.exam_at)}</td>
                  {showBranch && <td className={TD}>{branches.find((b) => b.id === e.branch_id)?.name ?? '—'}</td>}
                  <td className={TD}>
                    <span className="font-medium text-ink">{e.customer_name}</span>
                    {e.customer_phone && <span className="block text-xs text-muted">{formatPhone(e.customer_phone)}</span>}
                  </td>
                  <td className={TD}>{e.doctor_name ?? '—'}</td>
                  <td className={TD}>{e.optometrist_name ?? '—'}</td>
                  <td className={TD}>
                    <Badge tone={EXAM_STATUS_TONE[e.status]}>{EXAM_STATUS[e.status]}</Badge>
                    {e.order_id && <span className="mt-1 block text-xs text-muted">buyurtmaga bog'langan</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
      {page && <Pager total={page.total} limit={EXAMS_PAGE} offset={offset} onChange={setOffset} />}
    </div>
  )
}
