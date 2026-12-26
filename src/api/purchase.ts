import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import { httpStatus } from '@/api/errors'
import type { Page, Schemas, Variant } from '@/api/types'
import { clean } from '@/features/accounting/helpers'

export type Supplier = Schemas['SupplierOut']
export type SupplierIn = Schemas['SupplierIn']
export type SupplierBalance = Schemas['SupplierBalance']
export type PurchaseOrder = Schemas['POOut']
export type POStatus = Schemas['POStatus']
export type POIn = Schemas['POIn']
export type POUpdate = Schemas['POUpdate']
export type POLine = Schemas['POLineOut']
export type ReceiveIn = Schemas['app__modules__purchase__schemas__ReceiveIn']
export type ReturnIn = Schemas['ReturnIn']
export type Receipt = Schemas['ReceiptOut']
export type Decl = Schemas['DeclOut']
export type DeclIn = Schemas['DeclIn']
export type LastPrice = Schemas['LastPriceOut']

export const purchaseKeys = { all: ['purchase'] as const }

export interface PoFilters {
  status: string
  supplierId: string
  branchIds: string[]
  q?: string
  dateFrom?: string
  dateTo?: string
  offset: number
}

export function usePurchaseOrders(f: PoFilters, enabled = true) {
  return useQuery({
    queryKey: ['purchase', 'orders', f],
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<PurchaseOrder>>('/purchase-orders', {
          signal,
          params: clean({
            status: f.status,
            supplier_id: f.supplierId,
            branch_id: f.branchIds,
            q: f.q?.trim(),
            date_from: f.dateFrom,
            date_to: f.dateTo,
            limit: 50,
            offset: f.offset,
          }),
        })
      ).data,
    enabled,
    placeholderData: keepPreviousData,
  })
}

const LAST_PRICE_CHUNK = 200

/** Last confirmed purchase price per variant from one supplier (FastAPI expects repeated `variant_id=` keys). */
export function lastPricesQuery(supplierId: string, variantIds: string[]) {
  const uniqueIds = [...new Set(variantIds)].sort()
  return {
    queryKey: ['purchase', 'last-prices', supplierId, uniqueIds] as const,
    staleTime: 60_000,
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<Map<string, LastPrice>> => {
      const result = new Map<string, LastPrice>()
      if (!supplierId || uniqueIds.length === 0) return result
      for (let i = 0; i < uniqueIds.length; i += LAST_PRICE_CHUNK) {
        const chunk = uniqueIds.slice(i, i + LAST_PRICE_CHUNK)
        const params = new URLSearchParams()
        params.set('supplier_id', supplierId)
        for (const vid of chunk) params.append('variant_id', vid)
        const rows = (await api.get<LastPrice[]>('/purchase-orders/last-prices', { signal, params })).data
        for (const row of rows) result.set(row.variant_id, row)
      }
      return result
    },
  }
}

export function useLastPrices(supplierId: string, variantIds: string[], enabled = true) {
  const uniqueIds = [...new Set(variantIds)].sort()
  return useQuery({
    ...lastPricesQuery(supplierId, uniqueIds),
    enabled: enabled && Boolean(supplierId) && uniqueIds.length > 0,
  })
}

export const usePurchaseOrder = (id: string | undefined) =>
  useQuery({
    queryKey: ['purchase', 'order', id],
    queryFn: async ({ signal }) => (await api.get<PurchaseOrder>(`/purchase-orders/${id}`, { signal })).data,
    enabled: Boolean(id),
  })

export const usePOReceipts = (id: string | undefined) =>
  useQuery({
    queryKey: ['purchase', 'receipts', id],
    queryFn: async ({ signal }) => (await api.get<Receipt[]>(`/purchase-orders/${id}/receipts`, { signal })).data,
    enabled: Boolean(id),
  })

export function useSuppliers(f: { q: string; active: string; offset: number }, limit = 50) {
  return useQuery({
    queryKey: ['purchase', 'suppliers', f, limit],
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Supplier>>('/suppliers', {
          signal,
          // '' = all: the API defaults to active only, include_inactive lists both
          params: clean({
            q: f.q,
            active: f.active === '' ? undefined : f.active === '1',
            include_inactive: f.active === '' ? true : undefined,
            limit,
            offset: f.offset,
          }),
        })
      ).data,
    placeholderData: keepPreviousData,
  })
}

/** Every supplier for a Select (the backend caps a page at 200). */
export const useSupplierOptions = (enabled = true) =>
  useQuery({
    queryKey: ['purchase', 'suppliers', 'options'],
    queryFn: async ({ signal }) => (await api.get<Page<Supplier>>('/suppliers', { signal, params: { limit: 200 } })).data.items,
    enabled,
    staleTime: 60_000,
  })

export const useSupplierBalances = (branchIds: string[], enabled = true) =>
  useQuery({
    queryKey: ['purchase', 'supplier-balances', branchIds],
    queryFn: async ({ signal }) =>
      (await api.get<SupplierBalance[]>('/suppliers-balances', { signal, params: { branch_id: branchIds } })).data,
    enabled,
  })

export function useSaveSupplier() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: SupplierIn }) =>
      (id ? await api.put<Supplier>(`/suppliers/${id}`, body) : await api.post<Supplier>('/suppliers', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: purchaseKeys.all }),
  })
}

export function useSavePO() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, create, update }: { id?: string; create?: POIn; update?: POUpdate }) =>
      (id
        ? await api.patch<PurchaseOrder>(`/purchase-orders/${id}`, update)
        : await api.post<PurchaseOrder>('/purchase-orders', create)
      ).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: purchaseKeys.all }),
  })
}

function usePoAction(action: 'confirm' | 'cancel') {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await api.post<PurchaseOrder>(`/purchase-orders/${id}/${action}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: purchaseKeys.all }),
  })
}
export const useConfirmPO = () => usePoAction('confirm')
export const useCancelPO = () => usePoAction('cancel')

export function useReceivePO(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: ReceiveIn) => (await api.post<Receipt>(`/purchase-orders/${id}/receive`, body)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: purchaseKeys.all })
      await qc.invalidateQueries({ queryKey: ['stock'] })
    },
  })
}

export function useReturnPO(id: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: ReturnIn) => (await api.post<Receipt>(`/purchase-orders/${id}/return`, body)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: purchaseKeys.all })
      await qc.invalidateQueries({ queryKey: ['stock'] })
    },
  })
}

export const useCustoms = (offset: number, poId = '') =>
  useQuery({
    queryKey: ['purchase', 'customs', poId, offset],
    queryFn: async ({ signal }) =>
      (await api.get<Page<Decl>>('/customs', { signal, params: clean({ po_id: poId, limit: 50, offset }) })).data,
    placeholderData: keepPreviousData,
  })

export function useCreateDecl() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: DeclIn) => (await api.post<Decl>('/customs', body)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: purchaseKeys.all }),
  })
}

export function useConfirmDecl() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await api.post<Decl>(`/customs/${id}/confirm`)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: purchaseKeys.all })
      await qc.invalidateQueries({ queryKey: ['stock'] })
    },
  })
}

/**
 * Variants by id (PO, customs and price-list lines store only the id): GET /catalog/variants/{vid}, one request per
 * distinct id, cached; also finds inactive variants. Returns a Map id -> variant once all have answered.
 */
export function useVariantNames(ids: string[]) {
  const key = [...new Set(ids)].sort()
  return useQuery({
    queryKey: ['catalog', 'variants-by-id', key],
    enabled: key.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async ({ signal }) => {
      const found = new Map<string, Variant>()
      const got = await Promise.all(
        key.map((id) =>
          api
            .get<Variant>(`/catalog/variants/${id}`, { signal })
            .then((r) => r.data)
            .catch((e: unknown) => {
              if (httpStatus(e) === 404) return null // deleted ids simply have no name
              throw e
            }),
        ),
      )
      for (const v of got) if (v) found.set(v.id, v)
      return found
    },
  })
}

/** Up to 200 recent purchase orders for a Select (customs declaration form). */
export const usePoOptions = (enabled = true) =>
  useQuery({
    queryKey: ['purchase', 'orders', 'options'],
    queryFn: async ({ signal }) =>
      (await api.get<Page<PurchaseOrder>>('/purchase-orders', { signal, params: { limit: 200 } })).data.items,
    enabled,
    staleTime: 30_000,
  })
