import { isAxiosError } from 'axios'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import type { Page, Schemas } from '@/api/types'

export type ProductFull = Schemas['ProductOut']
export type ProductBody = Schemas['ProductIn']
export type ProductPatch = Schemas['ProductUpdate']
export type ProductType = Schemas['ProductType']
export type VariantRow = Schemas['VariantOut']
export type VariantBrief = Schemas['VariantBrief']
export type VariantPatch = Schemas['VariantUpdate']
export type CategoryRow = Schemas['app__modules__catalog__schemas__CategoryOut']
export type CategoryBody = Schemas['app__modules__catalog__schemas__CategoryIn']
export type CategoryKind = Schemas['CategoryKind']
export type Brand = Schemas['BrandOut']
export type Uom = Schemas['UomOut']
export type AttributeFull = Schemas['AttributeOut']
export type AttributeBody = Schemas['AttributeIn']
export type PriceList = Schemas['PriceListOut']
export type PriceListBody = Schemas['PriceListIn']
export type PriceItemBody = Schemas['PriceItemIn']
export type LensSpecBody = Schemas['LensSpecIn']
export type LensDesign = Schemas['LensDesign']

export const PRODUCTS_PAGE = 30

export interface ProductFilter {
  q: string
  categoryId: string
  type: ProductType | ''
  active: 'yes' | 'no' | 'all'
  offset: number
}

export const catalogKeys = {
  all: ['catalog'] as const,
  products: (f: ProductFilter) => ['catalog', 'products', f] as const,
  product: (id: string) => ['catalog', 'product', id] as const,
  categories: ['catalog', 'categories'] as const,
  brands: ['catalog', 'brands'] as const,
  uoms: ['catalog', 'uoms'] as const,
  attributes: ['catalog', 'attributes'] as const,
  pricelists: ['catalog', 'pricelists'] as const,
  variants: (q: string) => ['catalog', 'variants', q] as const,
}

export function useProducts(f: ProductFilter) {
  return useQuery({
    queryKey: catalogKeys.products(f),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<ProductFull>>('/catalog/products', {
          signal,
          params: {
            q: f.q || undefined,
            category_id: f.categoryId || undefined,
            type: f.type || undefined,
            active: f.active === 'all' ? undefined : f.active === 'yes',
            include_inactive: f.active === 'all' || undefined, // active and inactive together
            limit: PRODUCTS_PAGE,
            offset: f.offset,
          },
        })
      ).data,
  })
}

export function useProduct(id: string | undefined) {
  return useQuery({
    queryKey: catalogKeys.product(id ?? ''),
    enabled: Boolean(id),
    staleTime: 0,
    queryFn: async () => (await api.get<ProductFull>(`/catalog/products/${id}`)).data,
  })
}

export function useSaveProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: null; body: ProductBody } | { id: string; body: ProductPatch }) =>
      v.id === null
        ? (await api.post<ProductFull>('/catalog/products', v.body)).data
        : (await api.patch<ProductFull>(`/catalog/products/${v.id}`, v.body)).data,
    onSuccess: (p) => {
      qc.setQueryData(catalogKeys.product(p.id), p)
      void qc.invalidateQueries({ queryKey: ['catalog', 'products'] })
      void qc.invalidateQueries({ queryKey: ['catalog', 'variants'] })
    },
  })
}

/** Uploads or replaces a product picture (JPG, PNG, WEBP up to 8 MB). */
export function useUploadProductImage(productId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData()
      form.append('file', file)
      return (await api.put<ProductFull>(`/catalog/products/${productId}/image`, form)).data
    },
    onSuccess: (p) => {
      qc.setQueryData(catalogKeys.product(p.id), p)
      void qc.invalidateQueries({ queryKey: ['catalog', 'products'] })
      void qc.invalidateQueries({ queryKey: ['catalog', 'variants'] })
      void qc.invalidateQueries({ queryKey: ['pos', 'variants'] })
    },
  })
}

/** Removes the product picture. */
export function useDeleteProductImage(productId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => (await api.delete<ProductFull>(`/catalog/products/${productId}/image`)).data,
    onSuccess: (p) => {
      qc.setQueryData(catalogKeys.product(p.id), p)
      void qc.invalidateQueries({ queryKey: ['catalog', 'products'] })
      void qc.invalidateQueries({ queryKey: ['catalog', 'variants'] })
      void qc.invalidateQueries({ queryKey: ['pos', 'variants'] })
    },
  })
}

export function useGenerateBarcodes() {
  const qc = useQueryClient()
  return useMutation({
    // the reply is `{generated: number}` (an untyped `object` in the schema); anything else counts as 0
    mutationFn: async () => {
      const data = (await api.post<{ generated?: unknown }>('/catalog/products/generate-barcodes')).data
      return typeof data.generated === 'number' ? data.generated : 0
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: catalogKeys.all }),
  })
}

export function useUpdateVariant(productId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string; body: VariantPatch }) =>
      (await api.patch<VariantRow>(`/catalog/variants/${v.id}`, v.body)).data,
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: catalogKeys.product(productId) })
      void qc.invalidateQueries({ queryKey: ['catalog', 'variants'] })
    },
  })
}

/** Every category (flat, with its full path name); the tree is built from `parent_id`. */
/** Active categories; `includeInactive` also lists switched-off ones (to find and re-enable them). */
export function useCategoryList(includeInactive = false) {
  return useQuery({
    queryKey: includeInactive ? [...catalogKeys.categories, 'all'] : catalogKeys.categories,
    queryFn: async () =>
      (
        await api.get<CategoryRow[]>('/catalog/categories', {
          params: includeInactive ? { include_inactive: true } : undefined,
        })
      ).data,
    staleTime: 5 * 60_000,
  })
}

export function useSaveCategory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string | null; body: CategoryBody }) =>
      v.id
        ? (await api.put<CategoryRow>(`/catalog/categories/${v.id}`, v.body)).data
        : (await api.post<CategoryRow>('/catalog/categories', v.body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: catalogKeys.categories }),
  })
}

export function useBrands() {
  return useQuery({
    queryKey: catalogKeys.brands,
    queryFn: async () => (await api.get<Brand[]>('/catalog/brands')).data,
    staleTime: 5 * 60_000,
  })
}

export function useCreateBrand() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => (await api.post<Brand>('/catalog/brands', { name })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: catalogKeys.brands }),
  })
}

export function useUpdateBrand() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) =>
      (await api.put<Brand>(`/catalog/brands/${id}`, { name })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: catalogKeys.brands }),
  })
}

export function useUpdateUom() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Schemas['UomIn'] }) =>
      (await api.put<Uom>(`/catalog/uoms/${id}`, body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: catalogKeys.uoms }),
  })
}

export function useUoms() {
  return useQuery({
    queryKey: catalogKeys.uoms,
    queryFn: async () => (await api.get<Uom[]>('/catalog/uoms')).data,
    staleTime: 5 * 60_000,
  })
}

export function useCreateUom() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: Schemas['UomIn']) => (await api.post<Uom>('/catalog/uoms', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: catalogKeys.uoms }),
  })
}

export function useAttributes() {
  return useQuery({
    queryKey: catalogKeys.attributes,
    queryFn: async () => (await api.get<AttributeFull[]>('/catalog/attributes')).data,
    staleTime: 5 * 60_000,
  })
}

export function useSaveAttribute() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string | null; body: AttributeBody }) =>
      v.id
        ? (await api.put<AttributeFull>(`/catalog/attributes/${v.id}`, v.body)).data
        : (await api.post<AttributeFull>('/catalog/attributes', v.body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: catalogKeys.attributes }),
  })
}

export function usePriceLists() {
  return useQuery({
    queryKey: catalogKeys.pricelists,
    queryFn: async () => (await api.get<PriceList[]>('/catalog/pricelists')).data,
  })
}

export function useSavePriceList() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { id: string | null; body: PriceListBody }) =>
      v.id
        ? (await api.put<PriceList>(`/catalog/pricelists/${v.id}`, v.body)).data
        : (await api.post<PriceList>('/catalog/pricelists', v.body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: catalogKeys.pricelists }),
  })
}

/** Variant search for pickers (price list items, labels): name, SKU or barcode. */
export function useVariantFind(q: string) {
  return useQuery({
    queryKey: catalogKeys.variants(q),
    enabled: q.length >= 2,
    queryFn: async ({ signal }) =>
      (await api.get<Page<VariantRow>>('/catalog/variants', { signal, params: { q, active: true, limit: 20 } })).data
        .items,
  })
}

export type LabelFormat = '40x30' | '55x20'

/** Renders the price labels as an HTML page (the POST only renders, it changes nothing). */
export function useRenderLabels() {
  return useMutation({
    mutationFn: async (body: { format: LabelFormat; branch_id: string | null; items: { variant_id: string; copies: number }[] }) => {
      try {
        return (await api.post<string>('/catalog/labels', body, { responseType: 'text', transformResponse: (d: string) => d })).data
      } catch (err) {
        // the body was kept as text: an error reply is JSON, put it back so errorMessage() can read it
        if (isAxiosError(err) && typeof err.response?.data === 'string') {
          try {
            err.response.data = JSON.parse(err.response.data) as unknown
          } catch {
            /* not JSON: leave the generic message */
          }
        }
        throw err
      }
    },
  })
}
