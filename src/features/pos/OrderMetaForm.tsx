import { useState } from 'react'
import { Link } from 'react-router-dom'

import { errorMessage } from '@/api/errors'
import { useBranchEmployees } from '@/api/branches'
import { useDoctors, useUpdateOrderMeta } from '@/api/pos'
import type { DiagnosisType, Order } from '@/api/types'
import { IconUser } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Select } from '@/components/Select'
import { Alert, Button } from '@/components/ui'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'

/**
 * Admin correction of a finished order: referring doctor, seller and diagnosis type (PATCH /pos/orders/{id}/meta).
 * The backend recalculates the commission and writes the change to the audit log. Only changed fields are sent.
 */
export function OrderMetaForm({ order, onClose }: { order: Order; onClose: () => void }) {
  const doctors = useDoctors(order.branch_id)
  const sellers = useBranchEmployees(order.branch_id)
  const save = useUpdateOrderMeta(order.id)
  const [doctorId, setDoctorId] = useState(order.doctor_id ?? '')
  const [sellerId, setSellerId] = useState(order.seller_id ?? '')
  const [diagnosis, setDiagnosis] = useState<string>(order.diagnosis_type ?? '')

  const doctorOptions = [
    { value: '', label: "Shifokorsiz" },
    ...(doctors.data ?? []).map((d) => ({ value: d.id, label: d.full_name })),
  ]
  // the order's current doctor/seller may no longer be in the active lists: keep them selectable
  if (order.doctor_id && !doctorOptions.some((o) => o.value === order.doctor_id))
    doctorOptions.push({ value: order.doctor_id, label: order.doctor_name ?? 'Joriy shifokor' })
  const sellerOptions = [
    { value: '', label: 'Sotuvchisiz' },
    ...(sellers.data?.items ?? []).map((e) => ({ value: e.id, label: e.full_name })),
  ]
  if (order.seller_id && !sellerOptions.some((o) => o.value === order.seller_id))
    sellerOptions.push({ value: order.seller_id, label: 'Joriy sotuvchi' })

  const changed =
    doctorId !== (order.doctor_id ?? '') || sellerId !== (order.seller_id ?? '') || diagnosis !== (order.diagnosis_type ?? '')

  const submit = () => {
    save.mutate(
      {
        ...(doctorId !== (order.doctor_id ?? '') && { doctor_id: doctorId || null }),
        ...(sellerId !== (order.seller_id ?? '') && { seller_id: sellerId || null }),
        ...(diagnosis !== (order.diagnosis_type ?? '') && { diagnosis_type: (diagnosis || null) as DiagnosisType | null }),
      },
      { onSuccess: onClose },
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Ma'lumotni o'zgartirish"
      description={`Buyurtma ${order.number}`}
      size="sm"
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
        <Select label="Shifokor" value={doctorId} onChange={setDoctorId} options={doctorOptions} />
        <Select label="Sotuvchi" value={sellerId} onChange={setSellerId} options={sellerOptions} />
        <Select
          label="Yo'llanma turi"
          value={diagnosis}
          onChange={setDiagnosis}
          options={[{ value: '', label: 'Ko‘rsatilmagan' }, ...Object.entries(DIAGNOSIS).map(([v, l]) => ({ value: v, label: l }))]}
        />
        {order.customer_id && (
          <Link
            to={`/customers/${order.customer_id}`}
            onClick={onClose}
            className="flex min-h-10 items-center justify-between gap-2 rounded-md border border-line bg-paper px-3 py-2 text-sm font-medium text-ink transition-colors hover:border-field hover:bg-line-soft"
          >
            <span className="flex items-center gap-2 truncate">
              <IconUser size={16} className="shrink-0 text-coat" />
              <span className="truncate">{order.customer_name ?? 'Mijoz'}</span>
            </span>
            <span className="shrink-0 text-xs text-coat">Mijozni tahrirlash →</span>
          </Link>
        )}
        {(doctors.isError || sellers.isError) && <Alert tone="warn">{errorMessage(doctors.error ?? sellers.error)}</Alert>}
        {save.error && <Alert>{errorMessage(save.error)}</Alert>}
      </form>
    </Modal>
  )
}
