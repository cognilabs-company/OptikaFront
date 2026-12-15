import { useState } from 'react'

import { useBranches } from '@/api/branches'
import { type Job, JOB_FLOW, type JobStatus, useJobExam, useMasters, useSetJobStatus } from '@/api/workshop'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { Alert, Badge, Button, DefinitionList, Spinner, TextAreaField } from '@/components/ui'
import { PrescriptionTable } from '@/features/pos/ExamCard'
import { formatDate, formatDateTime } from '@/lib/format'
import { errorMessage } from '@/api/errors'
import { Link } from 'react-router-dom'

import { JOB_ACTION, JOB_LABEL, JOB_TONE } from './labels'
import { confirmMove } from './confirmMove'

/** Detail of one job: who, when, the prescription, the master and the note, and the allowed moves. */
export function JobModal({
  job,
  canUpdate,
  onClose,
}: {
  job: Job
  canUpdate: boolean
  onClose: () => void
}) {
  const exam = useJobExam(job.exam_id)
  const masters = useMasters(job.branch_id)
  const branches = useBranches().data
  const set = useSetJobStatus()
  const [master, setMaster] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const masterId = master ?? job.master_id ?? ''
  const noteText = note ?? job.note ?? ''
  const changed = masterId !== (job.master_id ?? '') || noteText.trim() !== (job.note ?? '')

  const send = (status: JobStatus) =>
    set.mutate(
      {
        id: job.id,
        body: { status, master_id: masterId || null, note: noteText.trim() || null },
      },
      { onSuccess: () => status !== job.status && onClose() },
    )
  const move = async (to: JobStatus) => {
    if (await confirmMove(to, job.number)) send(to)
  }

  return (
    <Modal open onClose={onClose} title={`Ish ${job.number}`} size="lg">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={JOB_TONE[job.status]}>{JOB_LABEL[job.status]}</Badge>
        </div>
        <DefinitionList
          items={[
            // JobOut carries the order number and customer (backend fills them; no pos.sell needed)
            { label: 'Mijoz', value: job.customer_name },
            {
              label: 'Telefon',
              value: job.customer_phone ? (
                <a href={`tel:${job.customer_phone}`} className="text-coat tabular-nums hover:underline">
                  {job.customer_phone}
                </a>
              ) : null,
            },
            { label: 'Buyurtma', value: job.order_number },
            { label: 'Filial', value: branches?.find((b) => b.id === job.branch_id)?.name },
            { label: 'Muddat', value: job.due_date ? formatDate(job.due_date) : null },
            { label: 'Yaratilgan', value: formatDateTime(job.created_at) },
            { label: 'Ishga olingan', value: job.started_at ? formatDateTime(job.started_at) : null },
            { label: "Tayyor bo'lgan", value: job.ready_at ? formatDateTime(job.ready_at) : null },
            { label: 'Topshirilgan', value: job.delivered_at ? formatDateTime(job.delivered_at) : null },
          ]}
        />
        {job.exam_id && (
          <section className="flex flex-col gap-2" aria-label="Retsept">
            <h3 className="text-sm font-semibold text-ink">Retsept</h3>
            {exam.isPending && <Spinner className="size-5" />}
            {exam.isError && <Alert>{errorMessage(exam.error)}</Alert>}
            {exam.data && (
              <div className="rounded-md border border-line p-3 text-sm">
                <PrescriptionTable exam={exam.data} />
                <Link className="mt-2 inline-block text-xs font-medium text-coat hover:underline" to={`/exams/${exam.data.id}`}>
                  {exam.data.number}: ko'rikni ochish
                </Link>
              </div>
            )}
          </section>
        )}
        {canUpdate && JOB_FLOW[job.status].length > 0 && (
          <>
            <Select
              label="Usta"
              value={masterId}
              onChange={setMaster}
              options={[
                { value: '', label: 'Tayinlanmagan' },
                ...(masters.data ?? []).map((m) => ({ value: m.id, label: m.full_name })),
              ]}
              hint={masters.isError ? errorMessage(masters.error) : "Faqat shu filialning ustalari"}
            />
            <TextAreaField label="Izoh" value={noteText} onChange={(e) => setNote(e.target.value)} />
          </>
        )}
        {!canUpdate && job.note && <DefinitionList items={[{ label: 'Izoh', value: job.note }]} />}
        {set.error && <Alert>{errorMessage(set.error)}</Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Yopish
          </Button>
          {canUpdate && changed && JOB_FLOW[job.status].length > 0 && (
            <Button variant="secondary" loading={set.isPending} onClick={() => send(job.status)}>
              Usta va izohni saqlash
            </Button>
          )}
          {canUpdate &&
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
        </div>
      </div>
    </Modal>
  )
}
