import { usePartnerOptions } from '@/api/accounting'

/** Beneficiary id → name. Doctors and employees are short lists (the same ones the partner pickers use). */
export function useBeneficiaryName(): (id: string) => string {
  const doctors = usePartnerOptions('doctor', '')
  const employees = usePartnerOptions('employee', '')
  return (id) =>
    doctors.data?.find((o) => o.value === id)?.label ??
    employees.data?.find((o) => o.value === id)?.label ??
    (doctors.isPending || employees.isPending ? '…' : '—')
}
