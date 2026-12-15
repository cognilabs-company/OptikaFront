import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'
import { PageHeader } from '@/components/ui'

// STUB from the lead: the helper owning this area replaces this whole file (keep the export name).
export const customersRoutes: RouteObject[] = [
  { path: 'customers', element: guard(['customer.read'], <div className="p-4 sm:p-6"><PageHeader title="Mijozlar" /></div>) },
  { path: 'doctors', element: guard(['customer.read', 'exam.read'], <div className="p-4 sm:p-6"><PageHeader title="Shifokorlar" /></div>) },
]
