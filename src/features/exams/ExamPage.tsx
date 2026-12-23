import { useId, useState } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate, useParams } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useBranchEmployees } from '@/api/branches'
import { useExam, useExamAction, useSaveExam } from '@/api/exams'
import type { ExamAction } from '@/api/exams'
import { examPrintUrl, useDoctors } from '@/api/pos'
import type { Customer, DiagnosisType, Exam } from '@/api/types'
import { Select } from '@/components/Select'
import { IconPrinter, IconUser } from '@/components/icons'
import { NUM, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Card, ErrorState, FIELD, LABEL, PageHeader, PageSpinner } from '@/components/ui'
import { CustomerChoice } from '@/features/exams/CustomerChoice'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'
import { useCurrentBranch } from '@/lib/currentBranch'
import { formatDateTime, formatDiopter, formatQty } from '@/lib/format'
import { POSITION_LABEL } from '@/lib/labels'
import { confirmAction } from '@/lib/confirm'
import { hasPerm } from '@/lib/permissions'
import { useUnsavedGuard } from '@/lib/unsaved'

import { ContactLensSection, ExamExtrasView, KeratometrySection } from './ExamExtras'
import { EXAM_STATUS, EXAM_STATUS_TONE } from './labels'
import {
  EYES,
  EYE_FIELDS,
  FIELD_LABEL,
  type ClField,
  type ClText,
  type EyeField,
  type EyeName,
  type EyeText,
  type KeraField,
  type KeraText,
  clBody,
  clErrors,
  clIsEmpty,
  clText,
  eyeErrors,
  eyesBody,
  eyesText,
  keraErrors,
  keraText,
  normalizeRx,
} from './rx'
import { ScrollArea } from '@/components/ScrollArea'
import { formatPhone } from '@/lib/phone'

/** /exams/new and /exams/:id: a draft is edited here; a confirmed or cancelled exam is shown with its actions. */
export function ExamPage() {
  const { id } = useParams()
  const me = useMe().data
  const { branch } = useCurrentBranch()
  const exam = useExam(id)
  const notice = (useLocation().state as { notice?: string } | null)?.notice
  if (!branch) return null
  if (id && exam.isPending) return <PageSpinner />
  if (id && exam.isError) {
    return (
      <div className="p-4 sm:p-6">
        <ErrorState message={errorMessage(exam.error)} onRetry={() => void exam.refetch()} />
      </div>
    )
  }
  const e = exam.data
  const editable = hasPerm(me, 'exam.manage') && (!e || e.status === 'draft')

  return (
    <div className="flex max-w-5xl flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        crumbs={[{ label: "Ko'riklar", to: '/exams' }, { label: e ? e.number : "Yangi ko'rik" }]}
        title={e ? e.number : "Yangi ko'rik"}
        subtitle={
          e ? (
            <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
              <Badge tone={EXAM_STATUS_TONE[e.status]}>{EXAM_STATUS[e.status]}</Badge>
              <span>{formatDateTime(e.exam_at)}</span>
            </span>
          ) : (
            `Filial: ${branch.name}`
          )
        }
      />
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
  /** null = not touched: a new exam goes to whoever is signed in, a draft keeps its own */
  optometristId: string | null
  diagnosis: DiagnosisType
  eyes: Record<EyeName, EyeText>
  kera: Record<EyeName, KeraText>
  lens: Record<EyeName, ClText>
  segment: string
  vertex: string
  recommendation: string
}

function initial(e: Exam | undefined): FormState {
  const num = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(Number(v)))
  return {
    customer: null, // shown from the exam itself; chosen only for a new one
    doctorId: e?.doctor_id ?? '',
    optometristId: null,
    diagnosis: e?.diagnosis_type ?? 'retsept',
    eyes: eyesText(e),
    kera: keraText(e),
    lens: clText(e),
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
  const staff = useBranchEmployees(branchId)
  const people = staff.data?.items ?? []
  const [form, setForm] = useState<FormState>(() => initial(exam))
  const [left, setLeft] = useState(false) // saved and leaving: the guard must not ask
  const [tried, setTried] = useState(false)

  // the server takes only the branch's own staff here, but writes the signed-in employee itself when nobody is sent
  const self = me?.employee_id ?? ''
  const defaultOptometrist = exam ? (exam.optometrist_id ?? '') : people.some((p) => p.id === self) ? self : ''
  const optometrist = form.optometristId ?? defaultOptometrist

  // compared as the server will store it: "+1,5" and "1.50" are the same value, trailing spaces don't count
  const dirty = !left && (form.customer !== null || canon(bodyOf(form, exam)) !== canon(bodyOf(initial(exam), exam)))
  useUnsavedGuard(dirty) // also while saving: leaving would drop the "and confirm" step

  const errors = { OD: eyeErrors(form.eyes.OD), OS: eyeErrors(form.eyes.OS) }
  const segErr = rangeError(form.segment, 40)
  const vertErr = rangeError(form.vertex, 25)
  const noCustomer = !exam && !form.customer
  // what the server will store: an eye row exists with measurements or keratometry, a lens row with fitting values
  const noEyes = bodyOf(form, exam).eyes.length === 0 && EYES.every((n) => clIsEmpty(form.lens[n]))
  const invalid =
    noCustomer ||
    segErr !== null ||
    vertErr !== null ||
    EYES.some(
      (n) =>
        Object.keys(errors[n]).length > 0 ||
        Object.keys(keraErrors(form.kera[n])).length > 0 ||
        Object.keys(clErrors(form.lens[n])).length > 0,
    )
  const canConfirm = hasPerm(me, 'exam.confirm')

  const setEye = (eye: EyeName, f: EyeField, v: string) =>
    setForm((s) => ({ ...s, eyes: { ...s.eyes, [eye]: { ...s.eyes[eye], [f]: v } } }))

  const body = () => bodyOf(form, exam)
  const setKera = (eye: EyeName, f: KeraField, v: string) =>
    setForm((s) => ({ ...s, kera: { ...s.kera, [eye]: { ...s.kera[eye], [f]: v } } }))
  // one dominant eye at most: ticking one clears the other
  const setDominant = (eye: EyeName, on: boolean) =>
    setForm((s) => ({
      ...s,
      kera: {
        OD: { ...s.kera.OD, dominant: eye === 'OD' ? on : on ? false : s.kera.OD.dominant },
        OS: { ...s.kera.OS, dominant: eye === 'OS' ? on : on ? false : s.kera.OS.dominant },
      },
    }))
  const setLens = (eye: EyeName, f: ClField, v: string) =>
    setForm((s) => ({ ...s, lens: { ...s.lens, [eye]: { ...s.lens[eye], [f]: v } } }))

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
          body: { ...body(), optometrist_id: optometrist || null, customer_id: form.customer?.id ?? '', branch_id: branchId },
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
    <div className="flex flex-col gap-5">
      {!exam && (
        <section aria-label="Mijoz" className="max-w-xl">
          <CustomerChoice value={form.customer} onChange={(c) => setForm((s) => ({ ...s, customer: c }))} />
          {tried && noCustomer && <p className="mt-1 text-xs text-danger">Mijozni tanlang</p>}
        </section>
      )}
      {exam && (
        <Card as="div" className="flex items-center gap-3 p-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-coat-soft text-coat">
            <IconUser size={20} />
          </span>
          <div className="min-w-0">
            <div className="text-xs text-muted">Mijoz</div>
            <div className="truncate font-medium text-ink">
              {exam.customer_name}
              {exam.customer_phone && <span className="font-normal text-muted"> · {formatPhone(exam.customer_phone)}</span>}
            </div>
          </div>
        </Card>
      )}
      <form
        noValidate
        data-exam-form
        onSubmit={(e) => {
          e.preventDefault()
          submit(false)
        }}
        className="flex flex-col gap-5"
      >
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
          <legend className="sr-only">Ko'rik natijalari</legend>
          <Card as="div" className="grid items-start gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <Select
              id={`${id}-opt`}
              label="Optometrist"
              value={optometrist}
              onChange={(v) => setForm((s) => ({ ...s, optometristId: v === defaultOptometrist ? null : v }))}
              options={[
                // a new exam of a linked login is never left without one: the server writes them in
                ...(exam || !self ? [{ value: '', label: 'Tanlanmagan' }] : defaultOptometrist === '' ? [{ value: '', label: "O'zim" }] : []),
                ...[...people]
                  .sort((a, b) => Number(b.position === 'optometrist') - Number(a.position === 'optometrist'))
                  .map((p) => ({ value: p.id, label: p.full_name, hint: POSITION_LABEL[p.position] })),
                // someone who has left the branch since stays visible
                ...(exam?.optometrist_id && !people.some((p) => p.id === exam.optometrist_id)
                  ? [{ value: exam.optometrist_id, label: exam.optometrist_name ?? 'Xodim' }]
                  : []),
              ]}
              hint={
                staff.isError
                  ? "Xodimlar ro'yxati yuklanmadi"
                  : optometrist === '' && (exam || !self)
                    ? "Ko'rikni kim o'tkazganini tanlang"
                    : undefined
              }
            />
            <Select
              id={`${id}-doc`}
              label="Yo'llagan shifokor"
              value={form.doctorId}
              onChange={(v) => setForm((s) => ({ ...s, doctorId: v }))}
              options={[
                { value: '', label: 'Shifokorsiz' },
                ...(doctors.data ?? []).map((d) => ({
                  value: d.id,
                  label: `${d.full_name}${d.clinic ? `, ${d.clinic}` : ''}`,
                })),
                // an exam's doctor who is no longer on the branch list stays visible
                ...(exam?.doctor_id && !doctors.data?.some((d) => d.id === exam.doctor_id)
                  ? [{ value: exam.doctor_id, label: exam.doctor_name ?? 'Shifokor' }]
                  : []),
              ]}
            />
            <Select
              id={`${id}-dx`}
              label="Yo'llanma turi"
              value={form.diagnosis}
              onChange={(v) => setForm((s) => ({ ...s, diagnosis: v as DiagnosisType }))}
              options={Object.entries(DIAGNOSIS).map(([value, label]) => ({ value, label }))}
            />
          </Card>

          <ScrollArea className={WRAP}>
            <table className="w-full min-w-[52rem] text-left text-sm tabular-nums">
              <caption className="border-b border-line-soft px-4 py-3 text-left text-sm font-semibold text-ink">
                Natijalar: OD o'ng ko'z, OS chap ko'z (bo'sh qator saqlanmaydi)
              </caption>
              <thead>
                <tr>
                  <th scope="col" className={TH}>
                    Ko'z
                  </th>
                  {EYE_FIELDS.map((f) => (
                    <th key={f} scope="col" className={TH} translate="no">
                      {FIELD_LABEL[f]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {EYES.map((n) => (
                  <tr key={n} className="align-top">
                    <th scope="row" className={`${TD} text-left font-semibold text-ink`}>
                      <span translate="no">{n}</span>
                      <span className="block text-xs font-normal text-muted">{EYE_SIDE[n]}</span>
                    </th>
                    {EYE_FIELDS.map((f) => {
                      const err = errors[n][f]
                      const errId = `${id}-${n}-${f}-err`
                      return (
                        <td key={f} className={`${TD} align-top`}>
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
                            className="h-9 w-[4.5rem] rounded-md border border-field bg-surface px-2 text-sm tabular-nums focus:border-coat focus-visible:outline-offset-0 aria-invalid:border-danger"
                          />
                          {err && (
                            <span id={errId} className="mt-1 block max-w-[6rem] text-xs text-danger">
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
          </ScrollArea>

          <ContactLensSection
            value={form.lens}
            onChange={setLens}
            defaultOpen={EYES.some((n) => !clIsEmpty(form.lens[n]))}
          />
          <KeratometrySection
            value={form.kera}
            onChange={setKera}
            onDominant={setDominant}
            defaultOpen={EYES.some((n) => keraHasData(form.kera[n]))}
          />

          <Card as="div" className="grid gap-4 p-4 sm:grid-cols-2">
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
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor={`${id}-rec`} className={LABEL}>
                Tavsiya
              </label>
              <textarea
                id={`${id}-rec`}
                name="recommendation"
                rows={3}
                maxLength={2000}
                value={form.recommendation}
                onChange={(e) => setForm((s) => ({ ...s, recommendation: e.target.value }))}
                className={`${FIELD} h-auto py-2`}
              />
            </div>
          </Card>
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
          <span className="text-sm text-warn" aria-live="polite">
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
    // only when changed: the server refuses to take back somebody from another branch, even unchanged
    ...(form.optometristId !== null && { optometrist_id: form.optometristId || null }),
    diagnosis_type: form.diagnosis,
    segment_height: normalizeRx(form.segment) || null,
    vertex_distance: normalizeRx(form.vertex) || null,
    recommendation: form.recommendation.trim() || null,
    // the server replaces all eye and lens rows on save: always send everything the form holds
    eyes: eyesBody(form.eyes, exam, form.kera),
    contact_lenses: clBody(form.lens),
  }
}

/** Numbers compared by value ("1.50" = "1.5" = 1), everything else as is. */
function canon(body: ReturnType<typeof bodyOf>): string {
  return JSON.stringify(body, (_k, v: unknown) => (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v))
}

const keraHasData = (k: KeraText) => k.k1 !== '' || k.k2 !== '' || k.corneal_diameter !== '' || k.dominant

const EYE_SIDE: Record<EyeName, string> = { OD: "o'ng", OS: 'chap' }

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
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={LABEL}>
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
        className={`${FIELD} w-32 tabular-nums`}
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
    <div className="flex flex-col gap-5">
      <Card as="div">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 p-4 text-sm">
          <dt className="text-muted">Mijoz</dt>
          <dd className="font-medium text-ink">
            {exam.customer_name}
            {exam.customer_phone && <span className="font-normal text-muted"> · {formatPhone(exam.customer_phone)}</span>}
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
      </Card>
      <ScrollArea className={WRAP}>
        <table className="w-full min-w-[40rem] text-left text-sm tabular-nums">
          <caption className="sr-only">Natijalar</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>
                Ko'z
              </th>
              {EYE_FIELDS.map((f) => (
                <th key={f} scope="col" className={`${TH} text-right`} translate="no">
                  {FIELD_LABEL[f]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {exam.eyes.length === 0 ? (
              <tr>
                <td colSpan={EYE_FIELDS.length + 1} className={`${TD} py-6 text-center text-muted`}>
                  Natija kiritilmagan
                </td>
              </tr>
            ) : (
              exam.eyes.map((e) => (
                <tr key={e.eye}>
                  <th scope="row" className={`${TD} text-left font-semibold`}>
                    <span translate="no">{e.eye}</span>
                    <span className="block text-xs font-normal text-muted">{EYE_SIDE[e.eye]}</span>
                  </th>
                  {EYE_FIELDS.map((f) => (
                    <td key={f} className={`${TD} ${NUM}`}>
                      {shown(f, e[f])}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </ScrollArea>
      <ExamExtrasView exam={exam} />
      {(exam.segment_height || exam.vertex_distance) && (
        <p className="text-sm text-muted">
          {exam.segment_height && <>Segment: {formatQty(exam.segment_height)} mm. </>}
          {exam.vertex_distance && <>Verteks: {formatQty(exam.vertex_distance)} mm.</>}
        </p>
      )}
      {exam.recommendation && (
        <Card as="div" className="p-4">
          <p className="text-sm break-words whitespace-pre-line">
            <span className="text-muted">Tavsiya: </span>
            {exam.recommendation}
          </p>
        </Card>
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
  const run = async (a: ExamAction, ask?: { title: string; message: string; confirmLabel: string }) => {
    if (ask && !(await confirmAction({ ...ask, tone: 'danger' }))) return
    act.mutate({ id: exam.id, action: a })
  }
  const pending = (a: ExamAction) => act.isPending && act.variables.action === a
  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      {act.error && <Alert>{errorMessage(act.error)}</Alert>}
      <div className="flex flex-wrap gap-2">
        {/* a draft open for editing is confirmed with "Saqlash va tasdiqlash", which saves what is on screen */}
        {exam.status === 'draft' && !editing && hasPerm(me, 'exam.confirm') && (exam.eyes.length > 0 || exam.contact_lenses.length > 0) && (
          <Button variant="secondary" loading={pending('confirm')} disabled={off} onClick={() => void run('confirm')}>
            Tasdiqlash
          </Button>
        )}
        {exam.status !== 'draft' && !linked && hasPerm(me, 'exam.confirm') && (
          <Button variant="secondary" loading={pending('reset')} disabled={off} onClick={() => void run('reset')}>
            Qoralamaga qaytarish
          </Button>
        )}
        {exam.status !== 'cancelled' && !linked && hasPerm(me, 'exam.manage') && (
          <Button
            variant="danger"
            loading={pending('cancel')}
            disabled={off}
            onClick={() =>
              void run('cancel', {
                title: `${exam.number} bekor qilinsinmi?`,
                message: "Ko'rik bekor qilinadi. Keyin uni qoralamaga qaytarish mumkin.",
                confirmLabel: 'Bekor qilish',
              })
            }
          >
            Bekor qilish
          </Button>
        )}
        <a
          href={examPrintUrl(exam.id)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-md border border-line bg-surface px-4 text-sm font-medium text-ink hover:border-field hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
        >
          <IconPrinter size={16} />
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
