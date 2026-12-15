import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'
import { PageHeader } from '@/components/ui'

// STUB from the lead: the helper owning this area replaces this whole file (keep the export name).
export const accountingRoutes: RouteObject[] = [
  { path: 'accounting', element: guard(['accounting.read'], <div className="p-4 sm:p-6"><PageHeader title="Buxgalteriya" /></div>) },
]
