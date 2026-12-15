import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'
import { PageHeader } from '@/components/ui'

// STUB from the lead: the helper owning this area replaces this whole file (keep the export name).
export const crmRoutes: RouteObject[] = [
  { path: 'crm', element: guard(['crm.reminder.read'], <div className="p-4 sm:p-6"><PageHeader title="Call-center" /></div>) },
]
