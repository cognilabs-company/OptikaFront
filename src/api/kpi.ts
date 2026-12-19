/**
 * KPI endpoints. Their response type is NOT declared in the OpenAPI schema (docs/FRONTEND_QOLGAN_EKRANLAR.md §0),
 * so schema.d.ts has nothing to alias. Until the backend adds response_model, the shapes below follow the spec
 * (§1, §8) and the backend code, and every response is validated at runtime (a drift fails loudly, never silently).
 * Decimals arrive as strings; `margin` is absent without cost.view.
 */
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { api } from '@/api/client'

const dec = z.union([z.string(), z.number()]).transform(String) // Decimal → "123.45"
const decOrNull = dec.nullable().optional()

export const kpiSellerRow = z.object({
  employee_id: z.string(),
  name: z.string(),
  branch_id: z.string().nullable(),
  orders: z.number(),
  returns: z.number(),
  net_sales: dec,
  margin: decOrNull,
  discounts: dec,
  items: dec,
  avg_check: dec,
  commission: dec,
  target: dec,
  target_pct: decOrNull,
})
export const kpiSellerDailyRow = z.object({
  employee_id: z.string(),
  name: z.string(),
  date: z.string(),
  orders: z.number(),
  net_sales: dec,
  margin: decOrNull,
})
export const kpiDoctorRow = z.object({
  doctor_id: z.string(),
  name: z.string(),
  branch_id: z.string().nullable().optional(),
  branch_name: z.string().nullable().optional(),
  orders: z.number(),
  net_sales: dec,
  exams: z.number().optional(),
  commission: decOrNull,
  conversion_pct: decOrNull,
})
export const kpiMasterRow = z.object({
  employee_id: z.string(),
  name: z.string(),
  jobs_done: z.number(),
  avg_hours: z.number().nullable(),
  late: z.number(),
})
export const kpiBranchRow = z.object({
  branch_id: z.string(),
  branch: z.string(),
  date: z.string(),
  orders: z.number(),
  sales: dec,
  returns: dec,
  net_sales: dec,
  margin: decOrNull,
  avg_check: dec,
  payments: z.record(z.string(), dec), // {cash, card, credit, other}
})

export type KpiSellerRow = z.infer<typeof kpiSellerRow>
export type KpiSellerDailyRow = z.infer<typeof kpiSellerDailyRow>
export type KpiDoctorRow = z.infer<typeof kpiDoctorRow>
export type KpiMasterRow = z.infer<typeof kpiMasterRow>
export type KpiBranchRow = z.infer<typeof kpiBranchRow>

interface KpiParams {
  dateFrom: string
  dateTo: string
  employeeId?: string
  by?: 'branch'
}

function useKpi<T>(path: string, row: z.ZodType<T>, p: KpiParams, enabled = true) {
  return useQuery({
    queryKey: ['kpi', path, p],
    queryFn: async ({ signal }) =>
      z.array(row).parse(
        (
          await api.get(path, {
            signal,
            params: {
              date_from: p.dateFrom,
              date_to: p.dateTo,
              employee_id: p.employeeId || undefined,
              by: p.by || undefined,
            },
          })
        ).data,
      ),
    enabled: enabled && Boolean(p.dateFrom && p.dateTo),
    staleTime: 30_000,
  })
}

/** kpi.read_all: everyone in the user's branches; kpi.read_own: the backend returns only the user's own row. */
export const useKpiSellers = (p: KpiParams, enabled = true) => useKpi('/kpi/sellers', kpiSellerRow, p, enabled)
export const useKpiSellersDaily = (p: KpiParams, enabled = true) =>
  useKpi('/kpi/sellers/daily', kpiSellerDailyRow, p, enabled)
/** kpi.read_all only. */
export const useKpiDoctors = (p: KpiParams, enabled = true) => useKpi('/kpi/doctors', kpiDoctorRow, p, enabled)
export const useKpiMasters = (p: KpiParams, enabled = true) => useKpi('/kpi/masters', kpiMasterRow, p, enabled)
/** kpi.read_all only: revenue per branch × day with payment-type split. */
export const useKpiBranches = (p: KpiParams, enabled = true) => useKpi('/kpi/branches', kpiBranchRow, p, enabled)
