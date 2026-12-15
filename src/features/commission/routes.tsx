import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'
import { PageHeader } from '@/components/ui'

// STUB from the lead: the helper owning this area replaces this whole file (keep the export name).
export const commissionRoutes: RouteObject[] = [
  { path: 'commission', element: guard(['commission.read', 'kpi.read_all', 'kpi.read_own'], <div className="p-4 sm:p-6"><PageHeader title="Komissiya va KPI" /></div>) },
]
