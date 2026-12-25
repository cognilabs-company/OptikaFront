import { Navigate, type RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'
import { CUSTOMER_BOT } from '@/lib/features'

import { CrmLayout, FaqPage, LensesPage, NotificationsPage } from './lazy'

export const crmRoutes: RouteObject[] = [
  {
    path: 'crm',
    element: guard(['crm.reminder.read', 'crm.faq.manage'], <CrmLayout />),
    children: [
      { index: true, element: guard(['crm.reminder.read'], <LensesPage />) },
      { path: 'notifications', element: guard(['crm.reminder.read'], <NotificationsPage />) },
      { path: 'faq', element: CUSTOMER_BOT ? guard(['crm.faq.manage'], <FaqPage />) : <Navigate to="/crm" replace /> },
    ],
  },
]
