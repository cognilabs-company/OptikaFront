import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'
import { PageHeader } from '@/components/ui'

// STUB from the lead: the helper owning this area replaces this whole file (keep the export name).
export const settingsRoutes: RouteObject[] = [
  { path: 'settings', element: guard(['org.settings.manage', 'org.user.manage', 'org.branch.manage', 'org.employee.manage', 'pos.config.manage', 'audit.read'], <div className="p-4 sm:p-6"><PageHeader title="Sozlamalar" /></div>) },
]
