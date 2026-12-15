import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useExam, useExamAction, useSaveExam } from '@/api/exams'
import type { ExamAction } from '@/api/exams'
import { examPrintUrl, useDoctors } from '@/api/pos'
import type { Customer, DiagnosisType, Exam } from '@/api/types'
import { Alert, Button, PageSpinner } from '@/components/ui'
import { CustomerChoice } from '@/features/exams/CustomerChoice'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'
import { useCurrentBranch } from '@/lib/currentBranch'
import { formatDateTime, formatDiopter, formatQty } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'
import { useUnsavedGuard } from '@/lib/unsaved'

import { EXAM_STATUS, EXAM_STATUS_TONE } from './labels'
import {
  EYES,
  EYE_FIELDS,
  FIELD_LABEL,
  type EyeField,
  type EyeName,
  type EyeText,
  eyeErrors,
  eyeIsEmpty,
  eyesBody,
  eyesText,
  normalizeRx,
} from './rx'

/** /exams/new and /exams/:id: a draft is edited here; a confirmed or cancelled exam is shown with its actions. */
export function ExamPage() {
  const { id } = useParams()
  const me = useMe().data
  const { branch } = useCurrentBranch()
  const exam = useExam(id)
  const notice = (useLocation().state as { notice?: string } | null)?.notice
  if (!branch) return null
  if (id && exam.isPending) return <PageSpinner />
  if (id && exam.isError) return <Alert>{errorMessage(exam.error)}</Alert>
  const e = exam.data
  const editable = hasPerm(me, 'exam.manage') && (!e || e.status === 'draft')

  return (
    <div className="flex max-w-5xl flex-col gap-4 p-4 sm:p-6">
      <nav aria-label="Yo'l">
        <Link to="/exams" className="text-sm text-coat-strong underline hover:text-coat">
          Ko'riklar
        </Link>
      </nav>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold text-ink">{e ? e.number : "Yangi ko'rik"}</h1>
        {e && (
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${EXAM_STATUS_TONE[e.status]}`}>
            {EXAM_STATUS[e.status]}
          </span>
        )}
        {e && <span className="text-sm text-muted">{formatDateTime(e.exam_at)}</span>}
      </header>
      {notice && e?.status === 'draft' && <Alert>Ko'rik saqlandi, lekin tasdiqlanmadi: {notice}</Alert>}
      {editable ? (
        <ExamEditor key={e?.id ?? 'new'} exam={e} branchId={e?.branch_id ?? branch.id} />
      ) : e ? (
        <ExamView exam={e} />
      ) : (
        <Alert>Ko'rik yaratishga ruxsat yo'q</Alert>
      )}
      {e && !editable && <ExamActions exam={e} />}
    </div>
  )
}

interface FormState {
  customer: Customer | null
  doctorId: string
  diagnosis: DiagnosisType
  eyes: Record<EyeName, EyeText>
  segment: string
  vertex: string
  recommendation: string
}

function initial(e: Exam | undefined): FormState {
  const num = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(Number(v)))
  return {
    customer: null, // shown from the exam itself; chosen only for a new one
    doctorId: e?.doctor_id ?? '',
    diagnosis: e?.diagnosis_type ?? 'retsept',
    eyes: eyesText(e),
    segment: num(e?.segment_height),
    vertex: num(e?.vertex_distance),
    recommendation: e?.recommendation ?? '',
  }
}

function rangeError(raw: string, hi: number): string | null {
  const v = normalizeRx(raw)
  if (v === '') return null
  if (!/^\d+(\.\d+)?$/.test(v)) return 'Son kiriting'
  return Number(v) > hi ? `0…${hi}` : null
}

function ExamEditor({ exam, branchId }: { exam: Exam | undefined; branchId: string }) {
  const id = useId()
  const me = useMe().data
  const navigate = useNavigate()
  const save = useSaveExam()
  const confirm = useExamAction()
  const doctors = useDoctors(branchId)
  const [form, setForm] = useState<FormState>(() => initial(exam))
  const [left, setLeft] = useState(false) // saved and leaving: the guard must not ask
  const [tried, setTried] = useState(false)

  // compared as the server will store it: "+1,5" and "1.50" are the same value, trailing spaces don't count
  const dirty = !left && (form.customer !== null || canon(bodyOf(form, exam)) !== canon(bodyOf(initial(exam), exam)))
  useUnsavedGuard(dirty) // also while saving: leaving would drop the "and confirm" step

  const errors = { OD: eyeErrors(form.eyes.OD), OS: eyeErrors(form.eyes.OS) }
  const segErr = rangeError(form.segment, 40)
  const vertErr = rangeError(form.vertex, 25)
  const noCustomer = !exam && !form.customer
  const noEyes = EYES.every((n) => eyeIsEmpty(form.eyes[n]))
  const invalid =
    noCustomer || segErr !== null || vertErr !== null || EYES.some((n) => Object.keys(errors[n]).length > 0)
  const canConfirm = hasPerm(me, 'exam.confirm')

  const setEye = (eye: EyeName, f: EyeField, v: string) =>
    setForm((s) => ({ ...s, eyes: { ...s.eyes, [eye]: { ...s.eyes[eye], [f]: v } } }))

  const body = () => bodyOf(form, exam)

  const submit = (andConfirm: boolean) => {
    save.reset()
    confirm.reset()
    flushSync(() => setTried(true)) // the error marks render first, then the first one gets focus
    if (invalid || (andConfirm && noEyes)) {
      document.querySelector<HTMLElement>('[data-exam-form] [aria-invalid="true"]')?.focus()
      return
    }
    const done = (saved: Exam) => {
      if (andConfirm) {
        confirm.mutate(
          { id: saved.id, action: 'confirm' },
          // saved but not confirmed: the exam exists now, so a new one still moves to its page and says why
          { onSuccess: () => leave(saved), onError: (err) => !exam && leave(saved, errorMessage(err)) },
        )
        return
      }
      leave(saved)
    }
    if (exam) save.mutate({ id: exam.id, body: body() }, { onSuccess: done })
    else
      save.mutate(
        {
          id: null,
          body: { ...body(), customer_id: form.customer?.id ?? '', branch_id: branchId, contact_lenses: [] },
        },
        { onSuccess: done },
      )
  }
  const leave = (saved: Exam, notice?: string) => {
    flushSync(() => setLeft(true))
    if (!exam) void navigate(`/exams/${saved.id}`, { replace: true, state: { notice } })
    else {
      setForm(initial(saved)) // stay, showing the values as stored
      setLeft(false)
    }
  }

  const busy = save.isPending || confirm.isPending
  const error = save.error ?? confirm.error

  return (
    <div className="flex flex-col gap-4">
      {!exam && (
        <section aria-label="Mijoz" className="max-w-xl">
          <CustomerChoice value={form.customer} onChange={(c) => setForm((s) => ({ ...s, customer: c }))} />
          {tried && noCustomer && <p className="mt-1 text-xs text-danger">Mijozni tanlang</p>}
        </section>
      )}
      {exam && (
        <p className="text-sm">
          <span className="text-muted">Mijoz: </span>
          <span className="font-medium text-ink">{exam.customer_name}</span>
          {exam.customer_phone && <span className="text-muted"> · {exam.customer_phone}</span>}
        </p>
      )}
      <form
        noValidate
        data-exam-form
        onSubmit={(e) => {
          e.preventDefault()
          submit(false)
        }}
        className="flex flex-col gap-4"
      >
        <fieldset disabled={busy} className="flex flex-col gap-4">
          <legend className="sr-only">Ko'rik natijalari</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-doc`} className="text-sm font-medium text-ink">
                Yo'llagan shifokor
              </label>
              <select
                id={`${id}-doc`}
                name="doctor"
                value={form.doctorId}
                onChange={(e) => setForm((s) => ({ ...s, doctorId: e.target.value }))}
                className="rounded-md border border-field bg-surface px-3 py-2 text-sm text-ink"
              >
                <option value="">Shifokorsiz</option>
                {(doctors.data ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                    {d.clinic ? `, ${d.clinic}` : ''}
                  </option>
                ))}
                {/* an exam's doctor who is no longer on the branch list stays visible */}
                {exam?.doctor_id && !doctors.data?.some((d) => d.id === exam.doctor_id) && (
                  <option value={exam.doctor_id}>{exam.doctor_name ?? 'Shifokor'}</option>
                )}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-dx`} className="text-sm font-medium text-ink">
                Yo'llanma turi
              </label>
              <select
                id={`${id}-dx`}
                name="diagnosis"
                value={form.diagnosis}
                onChange={(e) => setForm((s) => ({ ...s, diagnosis: e.target.value as DiagnosisType }))}
                className="rounded-md border border-field bg-surface px-3 py-2 text-sm text-ink"
              >
                {Object.entries(DIAGNOSIS).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full min-w-[46rem] text-sm">
              <caption className="px-3 pt-2 text-left text-sm font-medium text-ink">
                Natijalar: OD o'ng ko'z, OS chap ko'z (bo'sh qator saqlanmaydi)
              </caption>
              <thead>
                <tr className="text-muted">
                  <th scope="col" className="px-2 py-2 text-left font-medium">
                    Ko'z
                  </th>
                  {EYE_FIELDS.map((f) => (
                    <th key={f} scope="col" className="px-2 py-2 text-left font-medium" translate="no">
                      {FIELD_LABEL[f]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {EYES.map((n) => (
                  <tr key={n} className="border-t border-line-soft align-top">
                    <th scope="row" className="px-2 py-2 text-left font-semibold text-ink" translate="no">
                      {n}
                    </th>
                    {EYE_FIELDS.map((f) => {
                      const err = errors[n][f]
                      const errId = `${id}-${n}-${f}-err`
                      return (
                        <td key={f} className="px-2 py-2">
                          <input
                            aria-label={`${n} ${FIELD_LABEL[f]}`}
                            aria-invalid={err ? true : undefined}
                            aria-describedby={err ? errId : undefined}
                            name={`${n}-${f}`}
                            inputMode={f.startsWith('va') ? 'text' : f === 'axis' ? 'numeric' : 'decimal'}
                            autoComplete="off"
                            spellCheck={false}
                            value={form.eyes[n][f]}
                            onChange={(e) => setEye(n, f, e.target.value)}
                            className="w-20 rounded-md border border-field px-2 py-1 tabular-nums aria-invalid:border-danger"
                          />
                          {err && (
                            <span id={errId} className="mt-0.5 block text-xs text-danger">
                              {err}
                            </span>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <SmallNumber
              label="Segment balandligi (mm)"
              name="segment"
              value={form.segment}
              error={segErr}
              onChange={(v) => setForm((s) => ({ ...s, segment: v }))}
            />
            <SmallNumber
              label="Verteks masofasi (mm)"
              name="vertex"
              value={form.vertex}
              error={vertErr}
              onChange={(v) => setForm((s) => ({ ...s, vertex: v }))}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-rec`} className="text-sm font-medium text-ink">
              Tavsiya
            </label>
            <textarea
              id={`${id}-rec`}
              name="recommendation"
              rows={3}
              maxLength={2000}
              value={form.recommendation}
              onChange={(e) => setForm((s) => ({ ...s, recommendation: e.target.value }))}
              className="rounded-md border border-field px-3 py-2 text-sm"
            />
          </div>
        </fieldset>

        {tried && invalid && (
          <p role="alert" className="text-sm text-danger">
            Xatolarni tuzating: qizil belgilangan maydonlar.
          </p>
        )}
        {error && <Alert>{errorMessage(error)}</Alert>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" loading={save.isPending && !confirm.isPending} disabled={busy}>
            {exam ? 'Saqlash' : "Ko'rikni saqlash"}
          </Button>
          {canConfirm && (
            <Button
              variant="secondary"
              onClick={() => submit(true)}
              loading={confirm.isPending}
              disabled={busy || noEyes}
              aria-describedby={noEyes ? `${id}-noeyes` : undefined}
            >
              Saqlash va tasdiqlash
            </Button>
          )}
          <span className="text-sm text-muted" aria-live="polite">
            {dirty ? "Saqlanmagan o'zgarishlar bor" : ''}
          </span>
        </div>
        {canConfirm && noEyes && (
          <p id={`${id}-noeyes`} className="text-xs text-muted">
            Tasdiqlash uchun kamida bitta ko'z natijasi kerak.
          </p>
        )}
      </form>
      {exam && <ExamActions exam={exam} disabled={dirty || busy} />}
    </div>
  )
}

/** The body as the server receives it; also the canonical form for "is anything unsaved". */
function bodyOf(form: FormState, exam: Exam | undefined) {
  return {
    doctor_id: form.doctorId || null,
    diagnosis_type: form.diagnosis,
    segment_height: normalizeRx(form.segment) || null,
    vertex_distance: normalizeRx(form.vertex) || null,
    recommendation: form.recommendation.trim() || null,
    eyes: eyesBody(form.eyes, exam),
  }
}

/** Numbers compared by value ("1.50" = "1.5" = 1), everything else as is. */
function canon(body: ReturnType<typeof bodyOf>): string {
  return JSON.stringify(body, (_k, v: unknown) => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v))
}

function SmallNumber({
  label,
  name,
  value,
  error,
  onChange,
}: {
  label: string
  name: string
  value: string
  error: string | null
  onChange: (v: string) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        name={name}
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        className="w-32 rounded-md border border-field px-3 py-2 text-sm aria-invalid:border-danger"
      />
      {error && (
        <span id={`${id}-err`} className="text-xs text-danger">
          {error}
        </span>
      )}
    </div>
  )
}

/** Read-only exam: everything that was measured, as a table per eye. */
function ExamView({ exam }: { exam: Exam }) {
  const shown = (f: EyeField, v: string | number | null | undefined) => {
    if (v === null || v === undefined || v === '') return '—'
    if (f === 'sph' || f === 'cyl' || f === 'add_power') return formatDiopter(String(v))
    if (f === 'axis') return `${v}°`
    if (f === 'pd_far' || f === 'pd_near') return formatQty(String(v))
    return String(v)
  }
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Mijoz</dt>
        <dd>
          {exam.customer_name}
          {exam.customer_phone && <span className="text-muted"> · {exam.customer_phone}</span>}
        </dd>
        <dt className="text-muted">Shifokor</dt>
        <dd>
          {exam.doctor_name ?? '—'}
          {exam.doctor_name && <span className="text-muted"> · {DIAGNOSIS[exam.diagnosis_type]}</span>}
        </dd>
        <dt className="text-muted">Optometrist</dt>
        <dd>{exam.optometrist_name ?? '—'}</dd>
        {exam.order_id && (
          <>
            <dt className="text-muted">Buyurtma</dt>
            <dd>bog'langan (retsept bo'yicha sotilgan)</dd>
          </>
        )}
      </dl>
      <div className="overflow-x-auto rounded-lg border border-line bg-surface">
        <table className="w-full min-w-[40rem] text-sm tabular-nums">
          <caption className="sr-only">Natijalar</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Ko'z
              </th>
              {EYE_FIELDS.map((f) => (
                <th key={f} scope="col" className="px-3 py-2 text-right font-medium" translate="no">
                  {FIELD_LABEL[f]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {exam.eyes.map((e) => (
              <tr key={e.eye} className="border-t border-line-soft">
                <th scope="row" className="px-3 py-2 text-left font-semibold" translate="no">
                  {e.eye}
                </th>
                {EYE_FIELDS.map((f) => (
                  <td key={f} className="px-3 py-2 text-right">
                    {shown(f, e[f])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(exam.segment_height || exam.vertex_distance) && (
        <p className="text-sm text-muted">
          {exam.segment_height && <>Segment: {formatQty(exam.segment_height)} mm. </>}
          {exam.vertex_distance && <>Verteks: {formatQty(exam.vertex_distance)} mm.</>}
        </p>
      )}
      {exam.recommendation && (
        <p className="text-sm break-words whitespace-pre-line">
          <span className="text-muted">Tavsiya: </span>
          {exam.recommendation}
        </p>
      )}
    </div>
  )
}

/** Status changes and printing. A prescription linked to an order can't be cancelled or reopened. */
function ExamActions({ exam, disabled = false }: { exam: Exam; disabled?: boolean }) {
  const me = useMe().data
  const act = useExamAction()
  const linked = exam.order_id !== null
  const editing = hasPerm(me, 'exam.manage') && exam.status === 'draft'
  const off = act.isPending || disabled
  const run = (a: ExamAction, question?: string) => {
    if (question && !window.confirm(question)) return
    act.mutate({ id: exam.id, action: a })
  }
  const pending = (a: ExamAction) => act.isPending && act.variables.action === a
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      {act.error && <Alert>{errorMessage(act.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        {/* a draft open for editing is confirmed with "Saqlash va tasdiqlash", which saves what is on screen */}
        {exam.status === 'draft' && !editing && hasPerm(me, 'exam.confirm') && exam.eyes.length > 0 && (
          <Button variant="secondary" loading={pending('confirm')} disabled={off} onClick={() => run('confirm')}>
            Tasdiqlash
          </Button>
        )}
        {exam.status !== 'draft' && !linked && hasPerm(me, 'exam.confirm') && (
          <Button variant="secondary" loading={pending('reset')} disabled={off} onClick={() => run('reset')}>
            Qoralamaga qaytarish
          </Button>
        )}
        {exam.status !== 'cancelled' && !linked && hasPerm(me, 'exam.manage') && (
          <Button
            variant="ghost"
            loading={pending('cancel')}
            disabled={off}
            onClick={() => run('cancel', `${exam.number} bekor qilinsinmi?`)}
          >
            Bekor qilish
          </Button>
        )}
        <a
          href={examPrintUrl(exam.id)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-md border border-field px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
        >
          Chop etish<span className="sr-only"> (yangi oynada)</span>
        </a>
      </div>
      {disabled && !act.isPending && <p className="text-xs text-muted">Avval o'zgarishlarni saqlang.</p>}
      {linked && (
        <p className="text-xs text-muted">Buyurtmaga bog'langan: bekor qilib yoki qoralamaga qaytarib bo'lmaydi.</p>
      )}
    </div>
  )
}
