import { useState } from 'react'

import { type CallStatus, type LensRow, useRecordCall } from '@/api/crm'
import { CUSTOMER_SUB_PAGE, useCustomerCalls } from '@/api/customers'
import { errorMessage } from '@/api/errors'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { Alert, Badge, Button, Checkbox, SkeletonRows, TextAreaField } from '@/components/ui'
import { CALL_STATUS_LABEL, CALL_STATUS_TONE } from '@/features/customers/labels'
import { todayIso } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import { confirmDiscard } from '@/lib/unsaved'
import { formatPhone } from '@/lib/phone'

const RESULTS = ['called', 'no_answer', 'refused', 'postponed', 'wrong_number'] as const

/** Result of a call to one lens record, with that customer's earlier calls underneath. */
export function CallModal({ lens, onClose }: { lens: LensRow; onClose: () => void }) {
  const record = useRecordCall()
  const history = useCustomerCalls(lens.customer_id, 0, true)
  const [status, setStatus] = useState<CallStatus>('called')
  const [note, setNote] = useState('')
  const [next, setNext] = useState('')
  const [close, setClose] = useState(false)
  const [dirty, setDirty] = useState(false)
  const touch = () => setDirty(true)

  const leave = async () => {
    if (dirty && !(await confirmDiscard())) return
    onClose()
  }
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    record.mutate(
      { id: lens.id, body: { status, note: note.trim() || null, next_call_date: next || null, close } },
      { onSuccess: onClose },
    )
  }

  return (
    <Modal
      open
      onClose={() => void leave()}
      title="Qo'ng'iroq natijasi"
      description={`${lens.customer}${lens.phone ? `, ${formatPhone(lens.phone)}` : ''} — ${lens.product}`}
      size="lg"
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Select
          label="Natija"
          value={status}
          onChange={(v) => {
            setStatus(v as CallStatus)
            touch()
          }}
          options={RESULTS.map((s) => ({ value: s, label: CALL_STATUS_LABEL[s] }))}
        />
        <TextAreaField
          label="Izoh"
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            touch()
          }}
        />
        <DateField
          label="Keyingi qo'ng'iroq sanasi"
          value={next}
          min={todayIso()}
          onChange={(v) => {
            setNext(v)
            touch()
          }}
        />
        <Checkbox
          label="Yozuvni yopish"
          hint="Endi qo'ng'iroq kerak emas: bu linza uchun boshqa eslatilmaydi"
          checked={close}
          onChange={(e) => {
            setClose(e.target.checked)
            touch()
          }}
        />
        {record.error && <Alert>{errorMessage(record.error)}</Alert>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={() => void leave()}>
            Bekor qilish
          </Button>
          <Button type="submit" loading={record.isPending}>
            Saqlash
          </Button>
        </div>

        <section aria-labelledby="call-history" className="flex flex-col gap-2 border-t border-line-soft pt-3">
          <h3 id="call-history" className="text-sm font-semibold text-ink">
            Mijozning oldingi qo'ng'iroqlari
          </h3>
          {history.isPending && <SkeletonRows rows={2} />}
          {history.isError && <Alert>{errorMessage(history.error)}</Alert>}
          {history.data && history.data.items.length === 0 && <p className="text-sm text-muted">Hali qo'ng'iroq bo'lmagan.</p>}
          {history.data && history.data.items.length > 0 && (
            <ul className="flex flex-col divide-y divide-line-soft text-sm">
              {history.data.items.slice(0, CUSTOMER_SUB_PAGE).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="tabular-nums text-muted">{formatDateTime(c.created_at)}</span>
                  <Badge tone={CALL_STATUS_TONE[c.status]}>{CALL_STATUS_LABEL[c.status]}</Badge>
                  {c.note && <span className="min-w-0 text-ink">{c.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </form>
    </Modal>
  )
}
