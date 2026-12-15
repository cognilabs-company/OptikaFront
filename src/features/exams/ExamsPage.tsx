import { Link } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { EXAMS_PAGE, useExams } from '@/api/exams'
import type { ExamStatus } from '@/api/types'
import { Pager } from '@/components/Pager'
import { TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, PageSpinner } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { formatDateTime } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useChoiceParam, usePaging, useSearchParam } from '@/lib/urlParams'

import { EXAM_STATUS, EXAM_STATUS_TONE } from './labels'

const STATUSES = Object.keys(EXAM_STATUS) as ExamStatus[]

/** Eye exams of the branch: find one (number, customer, phone), open it, or start a new one. */
export function ExamsPage() {
  const me = useMe().data
  const { branch } = useCurrentBranch()
  const [text, q, setText] = useSearchParam('q')
  const [status, setStatus] = useChoiceParam<ExamStatus | ''>('status', STATUSES, '')
  const [offset, setOffset] = usePaging()
  const list = useExams({ branchId: branch?.id ?? '', q, status, offset })
  if (!branch) return null
  const page = list.data

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink">Ko'riklar</h1>
        {hasPerm(me, 'exam.manage') && (
          <Link
            to="/exams/new"
            className="rounded-md bg-coat px-4 py-2 text-sm font-medium text-on-coat hover:bg-coat-strong"
          >
            Yangi ko'rik
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-64 flex-1 flex-col gap-1">
          <label htmlFor="exam-q" className="text-sm font-medium text-ink">
            Qidirish: raqam, mijoz yoki telefon
          </label>
          <input
            id="exam-q"
            name="q"
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="rounded-md border border-field px-3 py-2 text-sm"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="exam-status" className="text-sm font-medium text-ink">
            Holat
          </label>
          <select
            id="exam-status"
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as ExamStatus | '')}
            className="rounded-md border border-field bg-surface px-3 py-2 text-sm text-ink"
          >
            <option value="">Hammasi</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {EXAM_STATUS[s]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {list.isError && <Alert>{errorMessage(list.error)}</Alert>}
      {list.isPending && <PageSpinner compact />}
      {page && page.items.length === 0 && (
        <p className="text-sm text-muted">{q || status ? "Bunday ko'rik topilmadi" : "Bu filialda hali ko'rik yo'q"}</p>
      )}
      {page && page.items.length > 0 && (
        <div
          className={`${WRAP} ${list.isPlaceholderData ? 'opacity-60' : ''}`}
          aria-busy={list.isPlaceholderData || undefined}
        >
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>Raqam</th>
                <th className={TH}>Sana</th>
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
                    <Link to={`/exams/${e.id}`} className="font-medium text-coat-strong underline hover:text-coat">
                      {e.number}
                    </Link>
                  </td>
                  <td className={TD}>{formatDateTime(e.exam_at)}</td>
                  <td className={TD}>
                    {e.customer_name}
                    {e.customer_phone && <span className="block text-xs text-muted">{e.customer_phone}</span>}
                  </td>
                  <td className={TD}>{e.doctor_name ?? '—'}</td>
                  <td className={TD}>{e.optometrist_name ?? '—'}</td>
                  <td className={TD}>
                    <span className={`rounded px-1.5 py-0.5 text-xs ${EXAM_STATUS_TONE[e.status]}`}>
                      {EXAM_STATUS[e.status]}
                    </span>
                    {e.order_id && <span className="block text-xs text-muted">buyurtmaga bog'langan</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page && <Pager total={page.total} limit={EXAMS_PAGE} offset={offset} onChange={setOffset} />}
    </div>
  )
}
