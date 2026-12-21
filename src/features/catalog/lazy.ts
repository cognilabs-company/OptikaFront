import { lazy } from 'react'

export const CatalogLayout = lazy(() => import('./CatalogLayout').then((m) => ({ default: m.CatalogLayout })))
export const ProductsPage = lazy(() => import('./ProductsPage').then((m) => ({ default: m.ProductsPage })))
export const ProductPage = lazy(() => import('./ProductPage').then((m) => ({ default: m.ProductPage })))
export const CategoriesPage = lazy(() => import('./CategoriesPage').then((m) => ({ default: m.CategoriesPage })))
export const PricelistsPage = lazy(() => import('./PricelistsPage').then((m) => ({ default: m.PricelistsPage })))
export const LabelsPage = lazy(() => import('./LabelsPage').then((m) => ({ default: m.LabelsPage })))
export const LabServicesPage = lazy(() => import('./LabServicesPage').then((m) => ({ default: m.LabServicesPage })))
export const RefsPage = lazy(() => import('./RefsPage').then((m) => ({ default: m.RefsPage })))
