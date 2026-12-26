import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api/client";
import type {
  AdjustIn,
  BranchRef,
  Category,
  Count,
  CountLineSet,
  Location,
  Move,
  MoveType,
  Page,
  Quant,
  Schemas,
  ScrapIn,
  Transfer,
  TransferIn,
  TransferLineIn,
  TransferReceiveIn,
  TransferStatus,
} from "@/api/types";

const PAGE = 50;

/**
 * Keep the previous page on screen while the next one loads (filters, paging), but never another branch's data:
 * after a change of branches the table shows a spinner instead.
 */
function sameBranches(branchIds: string[], prev: readonly string[] | undefined) {
  return prev?.join() === branchIds.join();
}

export interface QuantFilter {
  branchIds: string[];
  q: string;
  includeZero: boolean;
  transit: boolean;
  offset: number;
}
export interface MoveFilter {
  branchIds: string[];
  variantId?: string;
  moveType?: MoveType;
  dateFrom?: string;
  dateTo?: string;
  offset: number;
}

export const stockKeys = {
  all: ["stock"] as const,
  quants: (f: QuantFilter) => ["stock", "quants", f] as const,
  lots: (locationId: string, variantId: string) =>
    ["stock", "lots", locationId, variantId] as const,
  moves: (f: MoveFilter) => ["stock", "moves", f] as const,
  locations: (branchId: string) => ["stock", "locations", branchId] as const,
  counts: (branchIds: string[], offset: number) =>
    ["stock", "counts", branchIds, offset] as const,
  count: (id: string) => ["stock", "count", id] as const,
  transfers: (
    branchIds: string[],
    status: TransferStatus | "",
    offset: number,
    q = "",
    dateFrom = "",
    dateTo = "",
  ) => ["stock", "transfers", branchIds, status, q, dateFrom, dateTo, offset] as const,
  transfer: (id: string) => ["stock", "transfer", id] as const,
};

/** Every stock write changes quantities everywhere: stock screens and the cashier's availability. */
function useInvalidateStock() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: stockKeys.all }),
      qc.invalidateQueries({ queryKey: ["pos", "availability"] }),
    ]);
}

// ---------- read ----------
/** On hand in every active branch (quantities only), for a product (all its variants) or one variant. */
export function useStockByBranch(
  f: { productId?: string; variantId?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: [...stockKeys.all, "by-branch", f] as const,
    queryFn: async ({ signal }) =>
      (
        await api.get<Schemas["BranchStockOut"][]>("/stock/by-branch", {
          params: { product_id: f.productId, variant_id: f.variantId },
          signal,
        })
      ).data,
    enabled: enabled && Boolean(f.productId || f.variantId),
  });
}

export function useQuants(f: QuantFilter) {
  return useQuery({
    queryKey: stockKeys.quants(f),
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Quant>>("/stock/quants", {
          params: {
            // transit stock sits between branches: not filtered by branch
            branch_id: f.transit ? undefined : f.branchIds,
            q: f.q || undefined,
            include_zero: f.includeZero,
            transit: f.transit,
            limit: PAGE,
            offset: f.offset,
          },
          signal,
        })
      ).data,
    enabled: f.branchIds.length > 0,
    placeholderData: (prev, q) =>
      sameBranches(f.branchIds, q?.queryKey[2].branchIds) ? prev : undefined,
  });
}

export function useMoves(f: MoveFilter) {
  return useQuery({
    queryKey: stockKeys.moves(f),
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Move>>("/stock/moves", {
          params: {
            branch_id: f.branchIds,
            variant_id: f.variantId,
            move_type: f.moveType,
            date_from: f.dateFrom,
            date_to: f.dateTo,
            limit: PAGE,
            offset: f.offset,
          },
          signal,
        })
      ).data,
    enabled: f.branchIds.length > 0,
    placeholderData: (prev, q) =>
      sameBranches(f.branchIds, q?.queryKey[2].branchIds) ? prev : undefined,
  });
}

/** On-hand lots of one product in one location (for picking a lot); empty for products without lots. */
export function lotQuantsQuery(locationId: string, variantId: string) {
  return {
    queryKey: stockKeys.lots(locationId, variantId),
    queryFn: async ({ signal }: { signal: AbortSignal }) =>
      (
        await api.get<Page<Quant>>("/stock/quants", {
          // limit 100: one product in one location has far fewer lots
          params: {
            location_id: locationId,
            variant_id: variantId,
            limit: 100,
          },
          signal,
        })
      ).data.items.filter((q) => q.lot_id !== null && Number(q.quantity) > 0),
    enabled: Boolean(locationId),
  };
}

/** Internal (warehouse) locations of a branch: where stock can be adjusted or counted. */
export function useStockLocations(branchId: string | undefined) {
  return useQuery({
    queryKey: stockKeys.locations(branchId ?? ""),
    queryFn: async () =>
      (
        await api.get<Location[]>("/locations", {
          params: { branch_id: branchId },
        })
      ).data.filter((l) => l.usage === "internal" && l.is_active),
    enabled: Boolean(branchId),
    staleTime: 10 * 60_000,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ["catalog", "categories"],
    queryFn: async () =>
      (await api.get<Category[]>("/catalog/categories")).data,
    staleTime: 10 * 60_000,
  });
}

// ---------- adjust / scrap ----------
export function useAdjust() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: async (body: AdjustIn) =>
      (await api.post<Move[]>("/stock/adjust", body)).data,
    onSuccess: invalidate,
  });
}

export function useSetQuantity() {
  const invalidate = useInvalidateStock();
  return useMutation({
    meta: { quietError: true }, // said by the form: after a 409 it stays there until the count is checked again
    mutationFn: async (body: Schemas["SetQuantityIn"]) =>
      (await api.post<Schemas["SetQuantityOut"]>("/stock/set-quantity", body)).data,
    onSuccess: invalidate,
  });
}

export function useScrap() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: async (body: ScrapIn) =>
      (await api.post<Move[]>("/stock/scrap", body)).data,
    onSuccess: invalidate,
  });
}

// ---------- inventory counts ----------
export function useCounts(branchIds: string[], offset: number) {
  return useQuery({
    queryKey: stockKeys.counts(branchIds, offset),
    queryFn: async () =>
      (
        await api.get<Page<Count>>("/stock/counts", {
          params: { branch_id: branchIds, limit: PAGE, offset },
        })
      ).data,
    enabled: branchIds.length > 0,
    placeholderData: (prev, q) =>
      sameBranches(branchIds, q?.queryKey[2]) ? prev : undefined,
  });
}

export function useCount(id: string) {
  return useQuery({
    queryKey: stockKeys.count(id),
    queryFn: async () => (await api.get<Count>(`/stock/counts/${id}`)).data,
  });
}

export function useStartCount() {
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: async (body: {
      location_id: string;
      category_id?: string | null;
      note?: string | null;
    }) => (await api.post<Count>("/stock/counts", body)).data,
    onSuccess: invalidate,
  });
}

/** Count writes answer with the whole count: put it straight into the cache. */
function useCountMutation<V>(
  id: string,
  fn: (v: V) => Promise<Count>,
  stockChanged = false,
  refreshOnError = false,
) {
  const qc = useQueryClient();
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: fn,
    onError: () =>
      refreshOnError
        ? qc.invalidateQueries({ queryKey: stockKeys.count(id) })
        : undefined,
    onSuccess: async (count) => {
      await qc.cancelQueries({ queryKey: stockKeys.count(id) }); // a late refetch must not overwrite this answer
      qc.setQueryData(stockKeys.count(id), count);
      await (stockChanged
        ? invalidate()
        : qc.invalidateQueries({ queryKey: ["stock", "counts"] }));
    },
  });
}

export function useSaveCountLines(id: string) {
  return useCountMutation(
    id,
    async (lines: CountLineSet[]) =>
      (await api.put<Count>(`/stock/counts/${id}/lines`, lines)).data,
  );
}

/** Saves unsaved lines first (one mutation, so the apply can't be lost if the sheet re-renders in between). */
export function useApplyCount(id: string) {
  return useCountMutation(
    id,
    async ({
      lines,
      uncountedAsZero,
    }: {
      lines: CountLineSet[];
      uncountedAsZero: boolean;
    }) => {
      if (lines.length > 0)
        await api.put<Count>(`/stock/counts/${id}/lines`, lines);
      return (
        await api.post<Count>(`/stock/counts/${id}/apply`, null, {
          params: { uncounted_as_zero: uncountedAsZero },
        })
      ).data;
    },
    true,
    true, // the lines may have been saved before the apply failed
  );
}

export function useCancelCount(id: string) {
  return useCountMutation(
    id,
    async () => (await api.post<Count>(`/stock/counts/${id}/cancel`)).data,
  );
}

// ---------- transfers ----------
export function useTransfers(
  branchIds: string[],
  status: TransferStatus | "",
  offset: number,
  filters?: { q?: string; dateFrom?: string; dateTo?: string },
) {
  const q = filters?.q?.trim() ?? "";
  const dateFrom = filters?.dateFrom ?? "";
  const dateTo = filters?.dateTo ?? "";
  return useQuery({
    queryKey: stockKeys.transfers(branchIds, status, offset, q, dateFrom, dateTo),
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Transfer>>("/transfers", {
          signal,
          params: {
            branch_id: branchIds,
            status: status || undefined,
            q: q || undefined,
            date_from: dateFrom || undefined,
            date_to: dateTo || undefined,
            limit: PAGE,
            offset,
          },
        })
      ).data,
    enabled: branchIds.length > 0,
    placeholderData: (prev, query) =>
      sameBranches(branchIds, query?.queryKey[2]) ? prev : undefined,
  });
}

export function useTransfer(id: string) {
  return useQuery({
    queryKey: stockKeys.transfer(id),
    queryFn: async () => (await api.get<Transfer>(`/transfers/${id}`)).data,
  });
}

/** Every active branch (not only the user's own): goods can be sent anywhere. */
export function useTransferDestinations(enabled: boolean) {
  return useQuery({
    queryKey: ["stock", "destinations"],
    queryFn: async () =>
      (await api.get<BranchRef[]>("/transfers/destinations")).data,
    enabled,
    staleTime: 10 * 60_000,
  });
}

export function useCreateTransfer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: TransferIn) =>
      (await api.post<Transfer>("/transfers", body)).data,
    onSuccess: (t) => {
      qc.setQueryData(stockKeys.transfer(t.id), t);
      return qc.invalidateQueries({ queryKey: ["stock", "transfers"] });
    },
  });
}

function useTransferMutation<V>(
  id: string,
  fn: (v: V) => Promise<Transfer>,
  stockChanged = false,
) {
  const qc = useQueryClient();
  const invalidate = useInvalidateStock();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (t) => {
      await qc.cancelQueries({ queryKey: stockKeys.transfer(id) });
      qc.setQueryData(stockKeys.transfer(id), t);
      await (stockChanged
        ? invalidate()
        : qc.invalidateQueries({ queryKey: ["stock", "transfers"] }));
    },
  });
}

export function useSaveTransferLines(id: string) {
  return useTransferMutation(
    id,
    async (lines: TransferLineIn[]) =>
      (await api.patch<Transfer>(`/transfers/${id}`, { lines })).data,
  );
}

export function useFillTransfer(id: string) {
  return useTransferMutation(
    id,
    async () =>
      (await api.post<Transfer>(`/transfers/${id}/fill`, { mode: "all" })).data,
  );
}

export function useSendTransfer(id: string) {
  return useTransferMutation(
    id,
    async () => (await api.post<Transfer>(`/transfers/${id}/send`)).data,
    true,
  );
}

export function useReceiveTransfer(id: string) {
  return useTransferMutation(
    id,
    async (body: TransferReceiveIn) =>
      (await api.post<Transfer>(`/transfers/${id}/receive`, body)).data,
    true,
  );
}

export function useCancelTransfer(id: string) {
  return useTransferMutation(
    id,
    async () => (await api.post<Transfer>(`/transfers/${id}/cancel`)).data,
    true,
  );
}
