import { examPrintUrl } from '@/api/pos'
import type { Exam } from '@/api/types'
import { IconPrinter } from '@/components/icons'
import { formatDateTime, formatDiopter, formatQty } from '@/lib/format'

/** One prescription, written the way opticians read it: a row per eye (OD right, OS left). */
export function PrescriptionTable({ exam, large = false }: { exam: Exam; large?: boolean }) {
  const set = (v: string | null | undefined) => v !== null && v !== undefined && Number(v) !== 0
  const add = exam.eyes.some((e) => set(e.add_power))
  const cell = `py-0.5 text-right ${large ? 'font-medium' : ''}`
  return (
    <table className={`w-full tabular-nums ${large ? 'text-base text-ink' : 'text-xs'}`}>
      <caption className="sr-only">
        {exam.number}: retsept ({formatDateTime(exam.exam_at)})
      </caption>
      <thead>
        <tr className="text-xs text-muted">
          <th scope="col" className="py-0.5 text-left font-normal">
            Ko'z
          </th>
          <th scope="col" className="py-0.5 text-right font-normal">
            SPH
          </th>
          <th scope="col" className="py-0.5 text-right font-normal">
            CYL
          </th>
          <th scope="col" className="py-0.5 text-right font-normal">
            AX
          </th>
          {add && (
            <th scope="col" className="py-0.5 text-right font-normal">
              ADD
            </th>
          )}
          <th scope="col" className="py-0.5 text-right font-normal">
            PD
          </th>
        </tr>
      </thead>
      <tbody>
        {exam.eyes.map((e) => (
          <tr key={e.eye}>
            <th scope="row" className="py-0.5 text-left font-medium whitespace-nowrap" translate="no">
              {e.eye}
              {large && (
                <span className="ml-1 text-xs font-normal text-muted">{e.eye === 'OD' ? "o'ng" : 'chap'}</span>
              )}
            </th>
            <td className={cell}>{formatDiopter(e.sph)}</td>
            <td className={cell}>{formatDiopter(e.cyl)}</td>
            <td className={cell}>{e.axis === null || e.axis === undefined ? '—' : `${e.axis}°`}</td>
            {add && <td className={cell}>{formatDiopter(e.add_power)}</td>}
            <td className={cell}>{set(e.pd_far) ? formatQty(e.pd_far ?? '') : '—'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function ExamPrintLink({ exam }: { exam: Pick<Exam, 'id' | 'number'> }) {
  return (
    <a
      href={examPrintUrl(exam.id)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-xs font-medium text-coat hover:underline"
    >
      <IconPrinter size={14} />
      {exam.number}: chop etish<span className="sr-only"> (yangi oynada)</span>
    </a>
  )
}
