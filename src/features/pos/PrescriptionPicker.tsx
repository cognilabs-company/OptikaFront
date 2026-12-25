import { type ReactNode, useId, useState } from 'react'

import { errorMessage } from '@/api/errors'
import type { Exam } from '@/api/types'
import { IconChevronDown } from '@/components/icons'
import { Alert, Badge, LABEL } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { ExamPrintLink, PrescriptionTable } from '@/features/pos/ExamCard'
import { examDay, rxText, usePrescriptions } from '@/features/pos/usePrescriptions'
import { formatDateTime, formatDiopter, formatQty } from '@/lib/format'

const FIRST = 2 // more free prescriptions than this are rare: the rest wait behind a button

/** The prescriptions that can be linked to this sale. Drawn only when there is at least one. */
export function PrescriptionPicker({ phone, onPick }: { phone: boolean; onPick: (e: Exam, on: boolean) => void }) {
  const id = useId()
  const { free } = usePrescriptions()
  const examIds = useCart((s) => s.examIds)
  const [all, setAll] = useState(false)
  const shown = free.filter((e, i) => all || i < FIRST || examIds.includes(e.id))
  const more = free.length - shown.length
  return (
    <section aria-labelledby={`${id}-h`} className="flex min-w-0 flex-col gap-2">
      <h3 id={`${id}-h`} className={LABEL}>
        Mijozning retsepti
      </h3>
      <ul className="flex flex-col gap-2">
        {shown.map((e) => (
          <FreeExam key={e.id} exam={e} checked={examIds.includes(e.id)} phone={phone} onPick={onPick} />
        ))}
      </ul>
      {more > 0 && (
        <button type="button" onClick={() => setAll(true)} className={ROW}>
          Yana {more} ta retsept
          <IconChevronDown size={16} />
        </button>
      )}
    </section>
  )
}

const ROW =
  'flex min-h-11 w-full touch-manipulation items-center justify-between gap-2 rounded-lg border border-line-soft px-3 py-2 text-left text-sm text-muted transition-colors hover:bg-line-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat'

function FreeExam({
  exam,
  checked,
  phone,
  onPick,
}: {
  exam: Exam
  checked: boolean
  phone: boolean
  onPick: (e: Exam, on: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <li
      className={`relative rounded-lg border-2 p-3 transition-colors ${
        checked ? 'border-coat bg-coat-soft' : 'border-line bg-surface hover:border-coat-tint'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        {/* the label is stretched over the card: a tap anywhere on it links the prescription */}
        <label className="flex min-w-0 cursor-pointer items-center gap-2.5 font-medium text-ink after:absolute after:inset-0">
          <input
            type="checkbox"
            className="relative z-10 size-5 shrink-0 accent-coat"
            checked={checked}
            onChange={(ev) => onPick(exam, ev.target.checked)}
          />
          <span className="truncate">{examDay(exam)}</span>
          <span className="sr-only">, {exam.number}</span>
        </label>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="relative z-10 -my-2 -mr-1 flex min-h-11 shrink-0 touch-manipulation items-center gap-1 rounded-md px-1 text-sm font-medium text-coat hover:underline focus-visible:outline-2 focus-visible:outline-coat"
        >
          Batafsil
          <IconChevronDown size={15} className={open ? 'rotate-180' : ''} />
        </button>
      </div>
      <ExamBody exam={exam} open={open} phone={phone} />
    </li>
  )
}

/** Used or unconfirmed prescriptions: one closed line, since they cannot be linked and only fill the window. */
export function OtherPrescriptions({ phone }: { phone: boolean }) {
  const { other } = usePrescriptions()
  const [open, setOpen] = useState(false)
  if (other.length === 0) return null
  const drafts = other.some((e) => e.status !== 'confirmed')
  return (
    <div className="flex flex-col gap-1">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={ROW}>
        {drafts ? 'Boshqa retseptlar' : 'Ishlatilgan retseptlar'} ({other.length})
        <IconChevronDown size={16} className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <ul aria-label="Bog'lab bo'lmaydigan retseptlar" className="divide-y divide-line-soft overflow-hidden rounded-lg border border-line-soft">
          {other.map((e) => (
            <OtherExam key={e.id} exam={e} phone={phone} />
          ))}
        </ul>
      )}
    </div>
  )
}

function OtherExam({ exam, phone }: { exam: Exam; phone: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full touch-manipulation items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-line-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat"
      >
        <span className="min-w-0">
          <span className="block text-ink">{examDay(exam)}</span>
          <span className="block truncate text-xs text-muted tabular-nums">{rxText(exam) || exam.number}</span>
        </span>
        <Badge tone={exam.status === 'confirmed' ? 'muted' : 'warn'}>
          {exam.status === 'confirmed' ? 'ishlatilgan' : 'tasdiqlanmagan'}
        </Badge>
      </button>
      {open && (
        <div className="px-3 pb-3">
          <ExamBody exam={exam} open phone={phone} />
        </div>
      )}
    </li>
  )
}

/** The measurements in large digits; the rest of the exam (only what was filled in) under "Batafsil". */
function ExamBody({ exam, open, phone }: { exam: Exam; open: boolean; phone: boolean }) {
  return (
    <>
      {exam.eyes.length > 0 ? (
        <PrescriptionTable exam={exam} large />
      ) : (
        <p className="text-sm text-muted">Ko'zoynak o'lchovi yozilmagan</p>
      )}
      {exam.recommendation && <p className="mt-2 text-sm break-words text-ink">{exam.recommendation}</p>}
      {open && (
        <div className="mt-2 border-t border-line pt-2">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            <Fact label="Raqami">{exam.number}</Fact>
            <Fact label="Ko'rik vaqti">{formatDateTime(exam.exam_at)}</Fact>
            <Fact label="Tekshirgan">{exam.optometrist_name}</Fact>
            <Fact label="Shifokor">{exam.doctor_name}</Fact>
            <Fact label="PD yaqin">{perEye(exam, (e) => e.pd_near && formatQty(e.pd_near))}</Fact>
            <Fact label="Ko'rish, uzoq">{perEye(exam, (e) => e.va_far)}</Fact>
            <Fact label="Ko'rish, yaqin">{perEye(exam, (e) => e.va_near)}</Fact>
            <Fact label="Segment">{exam.segment_height && `${formatQty(exam.segment_height)} mm`}</Fact>
            <Fact label="Verteks">{exam.vertex_distance && `${formatQty(exam.vertex_distance)} mm`}</Fact>
            {exam.contact_lenses.map((c) => (
              <Fact key={c.eye} label={`Linza ${c.eye}`}>
                {[
                  formatDiopter(c.sph),
                  c.cyl && `CYL ${formatDiopter(c.cyl)}`,
                  c.axis != null && `${c.axis}°`,
                  c.bc && `BC ${formatQty(c.bc)}`,
                  c.dia && `DIA ${formatQty(c.dia)}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Fact>
            ))}
          </dl>
          {/* the print page opens in a browser of its own, where the phone app is not signed in */}
          {!phone && (
            <div className="relative z-10 mt-2 w-fit">
              <ExamPrintLink exam={exam} />
            </div>
          )}
        </div>
      )}
    </>
  )
}

function perEye(exam: Exam, value: (e: Exam['eyes'][number]) => string | null | undefined): string {
  return exam.eyes
    .map((e) => [e.eye, value(e)] as const)
    .filter(([, v]) => v)
    .map(([eye, v]) => `${eye} ${v}`)
    .join(' · ')
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (!children) return null
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink tabular-nums">{children}</dd>
    </>
  )
}

/** No prescription to link: one quiet line, because a sale without one is the usual case. */
export function NoPrescription({ onPickCustomer }: { onPickCustomer: () => void }) {
  const { allowed, customerId, free, other, loading, error } = usePrescriptions()
  if (!allowed || free.length > 0) return null
  if (error) return <Alert>{errorMessage(error)}</Alert>
  if (customerId === null)
    return (
      <p className="text-sm text-muted">
        Retsept bo'yicha sotuvmi?{' '}
        <button
          type="button"
          onClick={onPickCustomer}
          className="min-h-9 touch-manipulation font-medium text-coat hover:underline focus-visible:outline-2 focus-visible:outline-coat"
        >
          Mijozni tanlang
        </button>
      </p>
    )
  return (
    <p className="text-sm text-muted">
      {loading
        ? 'Retsept tekshirilmoqda…'
        : other.length > 0
          ? "Bu mijozda yangi retsept yo'q."
          : "Bu mijozda retsept yo'q."}
    </p>
  )
}
