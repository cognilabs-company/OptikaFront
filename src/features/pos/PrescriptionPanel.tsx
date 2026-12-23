import { useId } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { useMe } from '@/api/auth'
import { useBranchEmployees } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import { useLabServiceIds } from '@/api/lab'
import { useCustomerExams, useDoctors } from '@/api/pos'
import type { DiagnosisType, Employee, Exam, Register } from '@/api/types'
import { useMasters } from '@/api/workshop'
import { IconGlasses } from '@/components/icons'
import { Select } from '@/components/Select'
import { Alert, Badge, Card, CardHeader } from '@/components/ui'
import { useCart } from '@/features/pos/cartStore'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'
import { ExamPrintLink, PrescriptionTable } from '@/features/pos/ExamCard'
import { LabServicesPanel } from '@/features/pos/LabServicesPanel'
import { formatDateTime } from '@/lib/format'

const SELLER_POSITIONS: ReadonlySet<Employee['position']> = new Set([
  'seller',
  'cashier',
  'consultant',
  'manager',
])

/**
 * A glasses sale is made by a prescription: the cashier links the customer's eye exam to the order and names
 * the referring doctor (it decides the doctor's commission). Both are optional for a plain sale.
 */
export function PrescriptionPanel({ register, bare = false }: { register: Register; bare?: boolean }) {
  const id = useId()
  const { customer, sellerId, doctorId, masterId, diagnosis, examIds, draftId, lineIds } = useCart(
    useShallow((s) => ({
      customer: s.customer,
      sellerId: s.sellerId,
      doctorId: s.doctorId,
      masterId: s.masterId,
      diagnosis: s.diagnosis,
      examIds: s.examIds,
      draftId: s.draft?.id ?? null,
      lineIds: s.lines.map((l) => l.key).join(','),
    })),
  )
  const setSeller = useCart((s) => s.setSeller)
  const setDoctor = useCart((s) => s.setDoctor)
  const setMaster = useCart((s) => s.setMaster)
  const labIds = useLabServiceIds(register.branch_id)
  const needsMaster = !masterId && lineIds.split(',').some((k) => labIds.has(k))
  const toggleExam = useCart((s) => s.toggleExam)
  const me = useMe()
  const employees = useBranchEmployees(register.branch_id)
  const doctors = useDoctors(register.branch_id)
  const masters = useMasters(register.branch_id)
  const exams = useCustomerExams(customer?.id ?? null)
  const selfName = employees.data?.items.find((e) => e.id === me.data?.employee_id)?.full_name

  const pickExam = (e: Exam, on: boolean) => {
    toggleExam(e.id, on)
    // the exam names who examined the customer: take it over unless the cashier chose a doctor already
    // (only a doctor of this branch's list: the select must be able to show what is sent)
    const known = doctors.data?.some((d) => d.id === e.doctor_id)
    if (on && !doctorId && e.doctor_id && known) setDoctor(e.doctor_id, e.diagnosis_type)
  }

  const body = (
    <div className={`grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] ${bare ? '' : 'p-4'}`}>
      <div className="flex min-w-0 flex-col gap-3">
        <Select
          label="Usta (bonus uchun)"
          value={masterId ?? ''}
          onChange={(v) => setMaster(v || null)}
          options={[
            { value: '', label: 'Ustasiz' },
            ...(masters.data ?? []).map((m) => ({
              value: m.id,
              label: m.full_name,
            })),
          ]}
          hint="Laboratoriya xizmati uchun ustaga komissiya qoidasi bo'yicha ulush yoziladi"
        />
        {needsMaster && (
          <Alert tone="warn">
            Chekda laboratoriya xizmati bor, lekin usta tanlanmagan: usta komissiyasi yozilmaydi. Ustani tanlang.
          </Alert>
        )}
        {employees.isError && <Alert>{errorMessage(employees.error)}</Alert>}
        {doctors.isError && <Alert>{errorMessage(doctors.error)}</Alert>}
        {masters.isError && <Alert>{errorMessage(masters.error)}</Alert>}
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
          {!customer ? (
            <p className="text-xs text-muted">Retseptni bog'lash uchun mijozni tanlang.</p>
          ) : exams.isError ? (
            <Alert>{errorMessage(exams.error)}</Alert>
          ) : exams.isPending ? (
            <p className="text-xs text-muted">Ko'riklar yuklanmoqda…</p>
          ) : exams.data.length === 0 ? (
            <p className="text-xs text-muted">Bu mijozning ko'rigi yo'q.</p>
          ) : (
            <ul aria-label="Mijozning ko'riklari" className="flex flex-col gap-2">
              {exams.data
                // the latest five, and any linked one wherever it is in the list
                .filter((e, i) => i < 5 || examIds.includes(e.id))
                .map((e) => {
                  const elsewhere = e.order_id !== null && e.order_id !== draftId
                  const checked = examIds.includes(e.id)
                  // only a confirmed exam is a prescription (the server refuses the rest); a checked one can be unchecked
                  const blocked = (elsewhere || e.status !== 'confirmed') && !checked
                  return (
                    <li key={e.id} className="rounded-md border border-line-soft p-3">
                      <label className="flex items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="mt-1 size-4 accent-coat"
                          checked={checked}
                          disabled={blocked}
                          onChange={(ev) => pickExam(e, ev.target.checked)}
                        />
                        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
                          <span className="font-medium text-ink">{e.number}</span>
                          <span className="text-muted">{formatDateTime(e.exam_at)}</span>
                          {e.status === 'draft' && <Badge tone="warn">tasdiqlanmagan</Badge>}
                          {elsewhere && <Badge tone="muted">boshqa buyurtmaga bog'langan</Badge>}
                        </span>
                      </label>
                      <div className="mt-1 pl-6">
                        <PrescriptionTable exam={e} />
                        {e.recommendation && <p className="mt-1 text-xs text-muted">{e.recommendation}</p>}
                        <ExamPrintLink exam={e} />
                      </div>
                    </li>
                  )
                })}
            </ul>
          )}
        {exams.data && exams.data.length > 5 && (
          <p className="text-xs text-muted">Oxirgi 5 ta ko'rik ko'rsatilgan (jami {exams.data.length} ta).</p>
        )}
      </div>
      <div className="min-w-0 border-line-soft lg:border-l lg:pl-5">
        <LabServicesPanel
          register={register}
          // a branch with one master: the service and its master in one tap
          onAdded={() => {
            const only = masters.data?.length === 1 ? masters.data[0] : undefined
            if (!useCart.getState().masterId && only) setMaster(only.id)
          }}
        />
      </div>
    </div>
  )

  if (bare) return body
  return (
    <Card aria-labelledby={`${id}-h`} className="flex flex-col">
      <CardHeader id={`${id}-h`} title="Shifokor va retsept (ixtiyoriy)" icon={<IconGlasses size={16} />} />
      {body}
    </Card>
  )
}
