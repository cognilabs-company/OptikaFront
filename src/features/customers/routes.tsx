import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import { CustomerPage, CustomersLayout, CustomersPage, DoctorPage, DoctorsPage } from './lazy'


export const customersRoutes: RouteObject[] = [
  {
    element: <CustomersLayout />,
    children: [
      { path: 'customers', element: guard(['customer.read'], <CustomersPage />) },
      { path: 'doctors', element: guard(['customer.read', 'exam.read'], <DoctorsPage />) },
    ],
  },
  { path: 'customers/:id', element: guard(['customer.read'], <CustomerPage />) },
  { path: 'doctors/:id', element: guard(['customer.read', 'exam.read'], <DoctorPage />) },
]
