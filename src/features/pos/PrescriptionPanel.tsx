import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { useMe } from '@/api/auth'
import { useBranchEmployees } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { useLabServiceIds } from '@/api/lab'
import { useDoctors } from '@/api/pos'
import type { DiagnosisType, Employee, Exam, Register } from '@/api/types'
import { useMasters } from '@/api/workshop'
import { IconChevronDown } from '@/components/icons'
import { Select } from '@/components/Select'
import { Alert } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'
import { LabServicesPanel } from '@/features/pos/LabServicesPanel'
import { NoPrescription, OtherPrescriptions, PrescriptionPicker } from '@/features/pos/PrescriptionPicker'
import { usePrescriptions } from '@/features/pos/usePrescriptions'

const SELLER_POSITIONS: ReadonlySet<Employee['position']> = new Set([
  'seller',
  'cashier',
  'consultant',
  'manager',
])

/**
 * What a glasses sale may need besides the goods: the customer's prescription, lab services with their master,
 * the referring doctor (it decides the doctor's commission) and another seller. All optional. A prescription
 * shows only when there is one; without one the window is just the services and the people.
 */
export function PrescriptionPanel({
  register,
  phone = false,
  onPickCustomer,
}: {
  register: Register
  phone?: boolean
  onPickCustomer: () => void
}) {
  const { doctorId, masterId } = useCart(useShallow((s) => ({ doctorId: s.doctorId, masterId: s.masterId })))
  const setDoctor = useCart((s) => s.setDoctor)
  const setMaster = useCart((s) => s.setMaster)
  const toggleExam = useCart((s) => s.toggleExam)
  const doctors = useDoctors(register.branch_id)
  const masters = useMasters([register.branch_id])
  const rx = usePrescriptions()

  const pickExam = (e: Exam, on: boolean) => {
    toggleExam(e.id, on)
    // the exam names who examined the customer: take it over unless the cashier chose a doctor already
    // (only a doctor of this branch's list: the select must be able to show what is sent)
    const known = doctors.data?.some((d) => d.id === e.doctor_id)
    if (on && !doctorId && e.doctor_id && known) setDoctor(e.doctor_id, e.diagnosis_type)
  }

  const services = (
    <LabServicesPanel
      register={register}
      phone={phone}
      // a branch with one master: the service and its master in one tap
      onAdded={() => {
        const only = masters.data?.length === 1 ? masters.data[0] : undefined
        if (!masterId && only) setMaster(only.id)
      }}
    />
  )
  const linkable = rx.free.length > 0 && <PrescriptionPicker phone={phone} onPick={pickExam} />
  const rest = (
    <div className="flex flex-col gap-2 empty:hidden">
      <NoPrescription onPickCustomer={onPickCustomer} />
      <OtherPrescriptions phone={phone} />
    </div>
  )

  if (phone)
    return (
      <div className="flex flex-col gap-5">
        {linkable && (
          <div className="flex flex-col gap-2">
            {linkable}
            {rest}
          </div>
        )}
        {services}
        <MasterField register={register} />
        <PeopleFolded register={register} />
        {!linkable && rest}
      </div>
    )
  // The computer keeps the places the cashiers know: the people on the left, the services on the right, whether
  // there is a prescription or not. A prescription is only added under the people.
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <MasterField register={register} hint="Laboratoriya xizmati uchun ustaga komissiya qoidasi bo'yicha ulush yoziladi" />
        <PeopleFields register={register} />
        {linkable}
        {rest}
      </div>
      <div className="min-w-0 border-line-soft lg:border-l lg:pl-5">{services}</div>
    </div>
  )
}

function MasterField({ register, hint }: { register: Register; hint?: string }) {
  const { masterId, lineIds } = useCart(
    useShallow((s) => ({ masterId: s.masterId, lineIds: s.lines.map((l) => l.key).join(',') })),
  )
  const setMaster = useCart((s) => s.setMaster)
  const labIds = useLabServiceIds(register.branch_id)
  const masters = useMasters([register.branch_id])
  const needsMaster = !masterId && lineIds.split(',').some((k) => labIds.has(k))
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Select
        label="Usta (bonus uchun)"
        value={masterId ?? ''}
        onChange={(v) => setMaster(v || null)}
        options={[
          { value: '', label: 'Ustasiz' },
          ...(masters.data ?? []).map((m) => ({ value: m.id, label: m.full_name })),
        ]}
        hint={hint}
      />
      {needsMaster && (
        <Alert tone="warn">
          Chekda laboratoriya xizmati bor, lekin usta tanlanmagan: usta komissiyasi yozilmaydi. Ustani tanlang.
        </Alert>
      )}
      {masters.isError && <Alert>{errorMessage(masters.error)}</Alert>}
    </div>
  )
}

/** The phone keeps the two rarely changed fields behind one line that says what they are set to. */
function PeopleFolded({ register }: { register: Register }) {
  const { sellerId, doctorId } = useCart(useShallow((s) => ({ sellerId: s.sellerId, doctorId: s.doctorId })))
  const me = useMe()
  const employees = useBranchEmployees(register.branch_id)
  const doctors = useDoctors(register.branch_id)
  const [open, setOpen] = useState(false)
  const seller =
    sellerId && sellerId !== me.data?.employee_id
      ? (employees.data?.items.find((e) => e.id === sellerId)?.full_name ?? 'tanlangan')
      : "o'zim"
  const doctor = doctorId ? (doctors.data?.find((d) => d.id === doctorId)?.full_name ?? 'tanlangan') : "yo'q"
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-12 w-full touch-manipulation items-center justify-between gap-2 rounded-lg border border-line-soft px-3 py-2 text-left text-sm active:bg-line-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
      >
        <span className="min-w-0">
          <span className="block font-medium text-ink">Shifokor va sotuvchi</span>
          <span className="block truncate text-xs text-muted">
            Shifokor: {doctor} · Sotuvchi: {seller}
          </span>
        </span>
        <IconChevronDown size={16} className={`shrink-0 text-muted ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <PeopleFields register={register} />}
    </div>
  )
}

function PeopleFields({ register }: { register: Register }) {
  const { sellerId, doctorId, diagnosis } = useCart(
    useShallow((s) => ({ sellerId: s.sellerId, doctorId: s.doctorId, diagnosis: s.diagnosis })),
  )
  const setSeller = useCart((s) => s.setSeller)
  const setDoctor = useCart((s) => s.setDoctor)
  const me = useMe()
  const employees = useBranchEmployees(register.branch_id)
  const doctors = useDoctors(register.branch_id)
  const selfName = employees.data?.items.find((e) => e.id === me.data?.employee_id)?.full_name
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {employees.isError && <Alert>{errorMessage(employees.error)}</Alert>}
      {doctors.isError && <Alert>{errorMessage(doctors.error)}</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Sotuvchi"
          value={sellerId && sellerId !== me.data?.employee_id ? sellerId : ''}
          onChange={(v) => setSeller(v || null)}
          options={[
            { value: '', label: selfName ? `${selfName} (o'zim)` : "Joriy kassir (o'zim)" },
            ...(employees.data?.items ?? [])
              .filter((e) => e.id !== me.data?.employee_id && (SELLER_POSITIONS.has(e.position) || e.id === sellerId))
              .map((e) => ({ value: e.id, label: e.full_name })),
          ]}
          hint="Chek va sotuvchi komissiyasida chiqadi"
        />
        <Select
          label="Yo'llagan shifokor"
          value={doctorId ?? ''}
          onChange={(v) => setDoctor(v || null, diagnosis ?? 'retsept')}
          options={[
            { value: '', label: 'Shifokorsiz' },
            ...(doctors.data ?? []).map((d) => ({
              value: d.id,
              label: `${d.full_name}${d.clinic ? `, ${d.clinic}` : ''}`,
            })),
          ]}
        />
        {doctorId && (
          <Select
            label="Yo'llanma turi"
            value={diagnosis ?? 'retsept'}
            onChange={(v) => setDoctor(doctorId, v as DiagnosisType)}
            options={Object.entries(DIAGNOSIS).map(([v, label]) => ({ value: v, label }))}
          />
        )}
      </div>
    </div>
  )
}
