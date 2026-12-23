import { useState } from 'react'
import { Link } from 'react-router-dom'

import { useBranches } from '@/api/branches'
import { errorMessage, httpStatus } from '@/api/errors'
import { type Job, JOB_FLOW, type JobStatus, useJobExam, useMasters, useSetJobStatus } from '@/api/workshop'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { Alert, Badge, Button, DefinitionList, Spinner, TextAreaField } from '@/components/ui'
import { PrescriptionTable } from '@/features/pos/ExamCard'
import { formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { EYE_LABEL } from '@/lib/labels'
import { toast } from '@/lib/toast'

import { useConfirmMove } from './confirmMove'
import { amountDue, JOB_ACTION, JOB_LABEL, JOB_TONE } from './labels'
import { formatPhone } from '@/lib/phone'

/** Detail of one job: who, when, the prescription, the master, due date, note, and the allowed moves. */
export function JobModal({
  job,
  canUpdate,
  canDeliver = false,
  canManageMaster = false,
  onClose,
}: {
  job: Job
  canUpdate: boolean
  canDeliver?: boolean
  canManageMaster?: boolean
  onClose: () => void
}) {
  const exam = useJobExam(job.exam_id)
  const masters = useMasters(job.branch_id)
  const branches = useBranches().data
  const set = useSetJobStatus()
  const confirmMove = useConfirmMove()
  const due = amountDue(job)
  const lines = job.lines ?? []
  const [master, setMaster] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [dueDate, setDueDate] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  const masterId = master ?? job.master_id ?? ''
  const noteText = note ?? job.note ?? ''
  const dueText = dueDate ?? job.due_date ?? ''

  const masterChanged = canManageMaster && masterId !== (job.master_id ?? '')
  const noteChanged = noteText.trim() !== (job.note ?? '')
  const dueChanged = dueText !== (job.due_date ?? '')
  const changed = masterChanged || noteChanged || dueChanged
  const isOpen = JOB_FLOW[job.status].length > 0
  const canEdit = canUpdate && job.can_work && isOpen
  const deliverOnly = !canEdit && job.status === 'ready' && (canUpdate || canDeliver)
  const lockedByOther = !job.can_work && isOpen && job.master_id !== null

  const onError = (err: unknown) => {
    if (httpStatus(err) === 409) toast.warning(errorMessage(err))
  }

  const send = (status: JobStatus) => {
    setLocalError(null)
    if (deliverOnly) {
      set.mutate(
        { id: job.id, body: { status: 'delivered' } },
        { onSuccess: onClose, onError },
      )
      return
    }
    const body: { status: JobStatus; master_id?: string | null; note?: string | null; due_date?: string | null } = {
      status,
    }
    if (masterChanged) body.master_id = masterId || null
    if (noteChanged) body.note = noteText.trim() || null
    if (dueChanged) body.due_date = dueText || null
    set.mutate(
      { id: job.id, body },
      { onSuccess: () => status !== job.status && onClose(), onError },
    )
  }

  const move = async (to: JobStatus) => {
    const autoClaim = to === 'in_progress' && !masterId && !canManageMaster
    if (!deliverOnly && ((to === 'in_progress' && !autoClaim) || to === 'ready') && !masterId) {
      setLocalError('Avval ustani tanlang')
      return
    }
    setLocalError(null)
    if (await confirmMove(to, job)) send(to)
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`Ish ${job.number}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} className="mr-auto">
            Yopish
          </Button>
          {canEdit && (
            <Button variant="secondary" loading={set.isPending} disabled={!changed} onClick={() => send(job.status)}>
              O'zgarishlarni saqlash
            </Button>
          )}
          {deliverOnly && (
            <Button variant="primary" loading={set.isPending} onClick={() => void move('delivered')}>
              {JOB_ACTION.delivered}
            </Button>
          )}
          {canEdit &&
            JOB_FLOW[job.status].map((to, i) => (
              <Button
                key={to}
                variant={i === 0 ? 'primary' : to === 'cancelled' ? 'danger' : 'secondary'}
                disabled={set.isPending}
                onClick={() => void move(to)}
              >
                {JOB_ACTION[to]}
              </Button>
            ))}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={JOB_TONE[job.status]}>{JOB_LABEL[job.status]}</Badge>
          {due && <Badge tone="warn">Qoldiq: {formatMoney(due)}</Badge>}
          {lockedByOther && (
            <Badge tone="neutral">{job.master_name ? `${job.master_name} olgan` : 'Boshqa usta olgan'}</Badge>
          )}
        </div>
        {lockedByOther && (
          <Alert tone="info">
            {job.master_name ? `${job.master_name} olgan` : 'Boshqa usta olgan'}: bu ishni faqat o'z ustasi yoki
            menejer o'zgartira oladi.
          </Alert>
        )}
        <DefinitionList
          items={[
            { label: 'Mijoz', value: job.customer_name },
            {
              label: 'Telefon',
              value: job.customer_phone ? (
                <a href={`tel:${job.customer_phone}`} className="text-coat tabular-nums hover:underline">
                  {formatPhone(job.customer_phone)}
                </a>
              ) : null,
            },
            { label: 'Buyurtma', value: job.order_number },
            { label: 'Filial', value: branches?.find((b) => b.id === job.branch_id)?.name },
            { label: 'Usta', value: job.master_name ?? 'tayinlanmagan' },
            { label: 'Muddat', value: job.due_date ? formatDate(job.due_date) : null },
            { label: 'Yaratilgan', value: formatDateTime(job.created_at) },
            { label: 'Ishga olingan', value: job.started_at ? formatDateTime(job.started_at) : null },
            { label: "Tayyor bo'lgan", value: job.ready_at ? formatDateTime(job.ready_at) : null },
            { label: 'Topshirilgan', value: job.delivered_at ? formatDateTime(job.delivered_at) : null },
          ]}
        />
        {lines.length > 0 && (
          <section className="flex flex-col gap-2" aria-label="Tovarlar">
            <h3 className="text-sm font-semibold text-ink">Tovarlar</h3>
            <ul className="divide-y divide-line-soft rounded-md border border-line text-sm">
              {lines.map((l, i) => (
                <li key={i} className="flex items-start gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1 break-words text-ink">{l.name}</span>
                  {l.eye && <span className="shrink-0 text-muted">{EYE_LABEL[l.eye] ?? l.eye}</span>}
                  <span className="shrink-0 font-medium text-ink tabular-nums">{formatQty(l.qty)} ta</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {job.exam_id && (
          <section className="flex flex-col gap-2" aria-label="Retsept">
            <h3 className="text-sm font-semibold text-ink">Retsept</h3>
            {exam.isPending && <Spinner className="size-5" />}
            {exam.isError && <Alert>{errorMessage(exam.error)}</Alert>}
            {exam.data && (
              <div className="rounded-md border border-line p-3 text-sm">
                <PrescriptionTable exam={exam.data} />
                <Link
                  className="mt-2 inline-block text-xs font-medium text-coat hover:underline"
                  to={`/exams/${exam.data.id}`}
                >
                  {exam.data.number}: ko'rikni ochish
                </Link>
              </div>
            )}
          </section>
        )}
        {canEdit && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {canManageMaster && (
                <Select
                  label="Usta"
                  value={masterId}
                  onChange={(v) => {
                    setMaster(v)
                    setLocalError(null)
                  }}
                  options={[
                    { value: '', label: 'Tayinlanmagan' },
                    ...(masters.data ?? []).map((m) => ({ value: m.id, label: m.full_name })),
                  ]}
                  hint={masters.isError ? errorMessage(masters.error) : 'Faqat shu filialning ustalari'}
                />
              )}
              <DateField
                label="Muddat"
                value={dueText}
                onChange={setDueDate}
              />
            </div>
            <TextAreaField label="Izoh" value={noteText} onChange={(e) => setNote(e.target.value)} />
          </>
        )}
        {!canEdit && job.note && <DefinitionList items={[{ label: 'Izoh', value: job.note }]} />}
        {(localError || set.error) && <Alert>{localError ?? errorMessage(set.error)}</Alert>}
      </div>
    </Modal>
  )
}
