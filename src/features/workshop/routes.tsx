import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import { WorkshopPage } from './lazy'

export const workshopRoutes: RouteObject[] = [{ path: 'workshop', element: guard(['workshop.read'], <WorkshopPage />) }]
