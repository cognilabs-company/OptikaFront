import type { RouteObject } from 'react-router-dom'

import { guard } from '@/app/guard'

import {
  CatalogLayout,
  CategoriesPage,
  LabelsPage,
  LabServicesPage,
  PricelistsPage,
  ProductPage,
  ProductsPage,
  RefsPage,
} from './lazy'

export const catalogRoutes: RouteObject[] = [
  {
    path: 'catalog',
    element: guard(['catalog.read'], <CatalogLayout />),
    children: [
      { index: true, element: <ProductsPage /> },
      { path: 'categories', element: <CategoriesPage /> },
      { path: 'lab', element: <LabServicesPage /> },
      { path: 'pricelists', element: <PricelistsPage /> },
      { path: 'labels', element: <LabelsPage /> },
      { path: 'refs', element: <RefsPage /> },
    ],
  },
  // the product page is a full page of its own (breadcrumbs, no tabs); "new" must come before ":id"
  { path: 'catalog/products/new', element: guard(['catalog.manage'], <ProductPage />) },
  { path: 'catalog/products/:id', element: guard(['catalog.read'], <ProductPage />) },
]
