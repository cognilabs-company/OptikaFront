import { useState } from 'react'
import { Link } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { useBranchEmployees } from '@/api/branches'
import { useCorrectPayment, useCustomerExams, useCustomerSearch, useDoctors, useUpdateOrderMeta } from '@/api/pos'
import type { DiagnosisType, Order, Register } from '@/api/types'
import { useMasters } from '@/api/workshop'
import { IconSearch, IconUser } from '@/components/icons'
import { DateField } from '@/components/DateField'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { Alert, Button, Checkbox, FIELD, LABEL, TextAreaField } from '@/components/ui'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'
import { formatMoney } from '@/lib/format'
import { toast } from '@/lib/toast'
import { useDebounce } from '@/lib/useDebounce'
import { formatPhone } from '@/lib/phone'

/**
 * Admin correction of a finished order: referring doctor, seller, master, customer, expected date, diagnosis type,
 * and note (PATCH /pos/orders/{id}/meta). Also supports payment method correction (POST /pos/orders/{id}/payments/correct).
 * Only changed fields are sent. Requires `pos.order.edit`.
 */
export function OrderMetaForm({
  order,
  register,
  onClose,
}: {
  order: Order
  register?: Register
  onClose: () => void
}) {
  const doctors = useDoctors(order.branch_id)
  const sellers = useBranchEmployees(order.branch_id)
  const masters = useMasters(order.branch_id)
  const save = useUpdateOrderMeta(order.id)

  const [doctorId, setDoctorId] = useState(order.doctor_id ?? '')
  const [sellerId, setSellerId] = useState(order.seller_id ?? '')
  const [masterId, setMasterId] = useState(order.master_id ?? '')
  const [diagnosis, setDiagnosis] = useState<string>(order.diagnosis_type ?? '')
  const [note, setNote] = useState(order.note ?? '')
  const [expectedDate, setExpectedDate] = useState(order.expected_date ?? '')
  const [customerId, setCustomerId] = useState(order.customer_id ?? '')
  const [customerName, setCustomerName] = useState(order.customer_name ?? '')
  const initialExamIds = order.exams.map((e) => e.id)
  const [examIds, setExamIds] = useState<string[]>(initialExamIds)
  const customerExams = useCustomerExams(customerId || null)
  const [custQuery, setCustQuery] = useState('')
  const debouncedCust = useDebounce(custQuery.trim(), 300)
  const custSearch = useCustomerSearch(debouncedCust)
  const custResults = debouncedCust.length >= 2 ? (custSearch.data ?? []) : []

  const [correctingPaymentId, setCorrectingPaymentId] = useState<string | null>(null)

  const doctorOptions = [
    { value: '', label: 'Shifokorsiz' },
    ...(doctors.data ?? []).map((d) => ({ value: d.id, label: d.full_name })),
  ]
  if (order.doctor_id && !doctorOptions.some((o) => o.value === order.doctor_id))
    doctorOptions.push({ value: order.doctor_id, label: order.doctor_name ?? 'Joriy shifokor' })

  const sellerOptions = [
    { value: '', label: 'Sotuvchisiz' },
    ...(sellers.data?.items ?? []).map((e) => ({ value: e.id, label: e.full_name })),
  ]
  if (order.seller_id && !sellerOptions.some((o) => o.value === order.seller_id))
    sellerOptions.push({ value: order.seller_id, label: order.seller_name ?? 'Joriy sotuvchi' })

  const masterOptions = [
    { value: '', label: 'Ustasiz' },
    ...(masters.data ?? []).map((m) => ({ value: m.id, label: m.full_name })),
  ]
  if (order.master_id && !masterOptions.some((o) => o.value === order.master_id))
    masterOptions.push({ value: order.master_id, label: order.master_name ?? 'Joriy usta' })

  const examsChanged =
    JSON.stringify([...examIds].sort()) !== JSON.stringify([...initialExamIds].sort())

  const changed =
    doctorId !== (order.doctor_id ?? '') ||
    sellerId !== (order.seller_id ?? '') ||
    masterId !== (order.master_id ?? '') ||
    diagnosis !== (order.diagnosis_type ?? '') ||
    note.trim() !== (order.note ?? '').trim() ||
    expectedDate !== (order.expected_date ?? '') ||
    customerId !== (order.customer_id ?? '') ||
    examsChanged

  const submit = () => {
    save.mutate(
      {
        ...(doctorId !== (order.doctor_id ?? '') && { doctor_id: doctorId || null }),
        ...(sellerId !== (order.seller_id ?? '') && { seller_id: sellerId || null }),
        ...(masterId !== (order.master_id ?? '') && { master_id: masterId || null }),
        ...(diagnosis !== (order.diagnosis_type ?? '') && {
          diagnosis_type: (diagnosis || null) as DiagnosisType | null,
        }),
        ...(note.trim() !== (order.note ?? '').trim() && { note: note.trim() || null }),
        ...(expectedDate !== (order.expected_date ?? '') && { expected_date: expectedDate || null }),
        ...(customerId !== (order.customer_id ?? '') && { customer_id: customerId || null }),
        ...(examsChanged && { exam_ids: examIds }),
      },
      {
        onSuccess: () => {
          toast.success("Buyurtma ma'lumotlari saqlandi")
          onClose()
        },
      },
    )
  }

  const correctingPayment = order.payments.find((p) => p.id === correctingPaymentId)
  const nonCreditMethods = (register?.methods ?? []).filter((m) => m.type !== 'credit' && m.is_active)

  if (correctingPayment && nonCreditMethods.length > 0) {
    return (
      <CorrectPaymentModal
        order={order}
        payment={correctingPayment}
        methods={nonCreditMethods}
        onBack={() => setCorrectingPaymentId(null)}
        onDone={onClose}
      />
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Ma'lumotni o'zgartirish"
      description={`Buyurtma ${order.number}`}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button type="submit" form="order-meta-form" loading={save.isPending} disabled={!changed}>
            Saqlash
          </Button>
        </>
      }
    >
      <form
        id="order-meta-form"
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Alert tone="info">Komissiya yangi ma'lumotga qarab qayta hisoblanadi. O'zgarish audit jurnaliga yoziladi.</Alert>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select label="Shifokor" value={doctorId} onChange={setDoctorId} options={doctorOptions} />
          <Select label="Sotuvchi" value={sellerId} onChange={setSellerId} options={sellerOptions} />
          <Select label="Usta" value={masterId} onChange={setMasterId} options={masterOptions} />
          <Select
            label="Yo'llanma turi"
            value={diagnosis}
            onChange={setDiagnosis}
            options={[
              { value: '', label: 'Ko‘rsatilmagan' },
              ...Object.entries(DIAGNOSIS).map(([v, l]) => ({ value: v, label: l })),
            ]}
          />
        </div>

        <DateField
          label="Tayyor bo'lish sanasi"
          value={expectedDate}
          onChange={setExpectedDate}
        />

        <div className="flex flex-col gap-2 rounded-md border border-line-soft p-3">
          <div className="flex items-center justify-between gap-2">
            <span className={LABEL}>Mijoz</span>
            {customerId && (
              <div className="flex items-center gap-3 text-xs">
                <Link
                  to={`/customers/${customerId}`}
                  onClick={onClose}
                  className="font-medium text-coat hover:underline"
                >
                  Ma'lumotini tahrirlash →
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setCustomerId('')
                    setCustomerName('')
                    setExamIds([])
                  }}
                  className="text-danger hover:underline"
                >
                  Olib tashlash
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 text-sm text-ink">
            <IconUser size={16} className="shrink-0 text-muted" />
            <span>{customerId ? customerName || 'Mijoz tanlangan' : 'Mijozsiz'}</span>
          </div>
          <div className="relative">
            <IconSearch size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={custQuery}
              onChange={(e) => setCustQuery(e.target.value)}
              placeholder="Boshqa mijozni qidirish (ism yoki telefon)…"
              autoComplete="off"
              className={`${FIELD} pl-9`}
            />
          </div>
          {custResults.length > 0 && (
            <ul className="max-h-40 divide-y divide-line-soft overflow-y-auto rounded-md border border-line bg-surface">
              {custResults.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (c.id !== customerId) setExamIds([])
                      setCustomerId(c.id)
                      setCustomerName(c.full_name)
                      setCustQuery('')
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-coat-soft"
                  >
                    <span className="font-medium text-ink">{c.full_name}</span>
                    {c.phone && <span className="text-xs text-muted tabular-nums">{formatPhone(c.phone)}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {customerId && customerExams.data && customerExams.data.length > 0 && (
          <fieldset className="flex flex-col gap-2 rounded-md border border-line-soft p-3">
            <legend className={`px-1 ${LABEL}`}>Retseptlar</legend>
            {customerExams.data.slice(0, 5).map((ex) => {
              const checked = examIds.includes(ex.id)
              const elsewhere = ex.order_id !== null && ex.order_id !== order.id
              const disabled = (elsewhere || ex.status !== 'confirmed') && !checked
              return (
                <Checkbox
                  key={ex.id}
                  label={`${ex.number}${elsewhere ? ' (boshqa buyurtmada)' : ex.status !== 'confirmed' ? ' (tasdiqlanmagan)' : ''}`}
                  checked={checked}
                  disabled={disabled}
                  onChange={(e) =>
                    setExamIds((prev) =>
                      e.target.checked ? [...new Set([...prev, ex.id])] : prev.filter((x) => x !== ex.id),
                    )
                  }
                />
              )
            })}
          </fieldset>
        )}

        <TextAreaField
          label="Izoh"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Masalan: tekinga berildi, sababi..."
          rows={3}
        />

        {order.payments.length > 0 && nonCreditMethods.length > 0 && (
          <div className="flex flex-col gap-2 rounded-md border border-line-soft p-3">
            <span className={LABEL}>To'lov usulini tuzatish</span>
            <ul className="flex flex-col gap-2">
              {order.payments.map((p) => {
                const method = register?.methods.find((m) => m.id === p.method_id)
                const isCredit = method?.type === 'credit'
                return (
                  <li key={p.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="tabular-nums text-ink">
                      {method?.name ?? 'To‘lov'} · <strong>{formatMoney(p.amount)}</strong>
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isCredit}
                      onClick={() => setCorrectingPaymentId(p.id)}
                    >
                      {isCredit ? 'Nasiya' : "Usulini o'zgartirish"}
                    </Button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        {(doctors.isError || sellers.isError || masters.isError) && (
          <Alert tone="warn">{errorMessage(doctors.error ?? sellers.error ?? masters.error)}</Alert>
        )}
        {save.error && <Alert>{errorMessage(save.error)}</Alert>}
      </form>
    </Modal>
  )
}

function CorrectPaymentModal({
  order,
  payment,
  methods,
  onBack,
  onDone,
}: {
  order: Order
  payment: Order['payments'][number]
  methods: Register['methods']
  onBack: () => void
  onDone: () => void
}) {
  const correct = useCorrectPayment(order.id)
  const [methodId, setMethodId] = useState(
    methods.find((m) => m.id !== payment.method_id)?.id ?? methods[0]?.id ?? payment.method_id,
  )
  const [reason, setReason] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!reason.trim()) return setLocalError("Sababni yozing")
    setLocalError(null)
    correct.mutate(
      {
        payment_id: payment.id,
        reason: reason.trim(),
        parts: [{ method_id: methodId, amount: payment.amount }],
      },
      {
        onSuccess: () => {
          toast.success("To'lov usuli tuzatildi")
          onDone()
        },
      },
    )
  }

  return (
    <Modal
      open
      onClose={onBack}
      title="To'lov usulini tuzatish"
      description={`Buyurtma ${order.number} · Summa: ${formatMoney(payment.amount)} (o'zgarmaydi)`}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onBack}>
            Orqaga
          </Button>
          <Button type="submit" form="correct-payment-form" loading={correct.isPending} disabled={!reason.trim()}>
            Saqlash
          </Button>
        </>
      }
    >
      <form id="correct-payment-form" onSubmit={submit} className="flex flex-col gap-4">
        <Select
          label="Yangi to'lov usuli"
          value={methodId}
          onChange={setMethodId}
          options={methods.map((m) => ({ value: m.id, label: m.name }))}
        />
        <TextAreaField
          label="Sabab"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            setLocalError(null)
          }}
          placeholder="Masalan: karta bilan to'langan edi"
          required
        />
        {(localError || correct.error) && <Alert>{localError ?? errorMessage(correct.error)}</Alert>}
      </form>
    </Modal>
  )
}
