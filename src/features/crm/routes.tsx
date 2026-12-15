import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import { CrmLayout, FaqPage, LensesPage, NotificationsPage } from './lazy'

export const crmRoutes: RouteObject[] = [
  {
    path: 'crm',
    element: guard(['crm.reminder.read', 'crm.faq.manage'], <CrmLayout />),
    children: [
      { index: true, element: guard(['crm.reminder.read'], <LensesPage />) },
      { path: 'notifications', element: guard(['crm.reminder.read'], <NotificationsPage />) },
      { path: 'faq', element: guard(['crm.faq.manage'], <FaqPage />) },
    ],
  },
]
