import { keepPreviousData, queryOptions, useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from '@/api/client'
import { UncertainResult, errorDetails, httpStatus } from '@/api/errors'
import type {
  CashMoveIn,
  Customer,
  Debt,
  DiagnosisType,
  Doctor,
  Exam,
  LineIn,
  Order,
  Page,
  PayLine,
  Payment,
  Register,
  Session,
  SessionSummary,
  Schemas,
  Variant,
} from '@/api/types'
import { fromTiyin, isDecimal, toMilli, toTiyin } from '@/lib/money'
import { searchText } from '@/lib/phone'

export const posKeys = {
  registers: (branchId: string) => ['pos', 'registers', branchId] as const,
  openSession: (registerId: string) => ['pos', 'session-open', registerId] as const,
  lastClosed: (registerId: string) => ['pos', 'session-last-closed', registerId] as const,
  summary: (sessionId: string) => ['pos', 'session-summary', sessionId] as const,
  variants: (branchId: string, q: string) => ['pos', 'variants', branchId, q] as const,
  availability: (branchId: string, ids: readonly string[]) => ['pos', 'availability', branchId, ids] as const,
  customers: (q: string) => ['pos', 'customers', q] as const,
  drafts: (sessionId: string) => ['pos', 'drafts', sessionId] as const,
  held: (sessionId: string) => ['pos', 'held', sessionId] as const,
  orders: ['pos', 'orders'] as const,
  orderList: (p: OrderFilter) => ['pos', 'orders', 'list', p] as const,
  order: (id: string) => ['pos', 'orders', 'one', id] as const,
  debt: (customerId: string) => ['pos', 'debt', customerId] as const,
  doctors: (branchId: string) => ['pos', 'doctors', branchId] as const,
  exams: (customerId: string) => ['pos', 'exams', customerId] as const,
}

export function useRegisters(branchId: string | undefined) {
  return useQuery({
    queryKey: posKeys.registers(branchId ?? ''),
    queryFn: async () => (await api.get<Register[]>('/pos/registers', { params: { branch_id: branchId } })).data,
    enabled: Boolean(branchId),
    select: (rows) => rows.filter((r) => r.is_active),
  })
}

/** The register's open session, or null. */
export function useOpenSession(registerId: string | undefined) {
  return useQuery({
    queryKey: posKeys.openSession(registerId ?? ''),
    queryFn: async () => {
      const page = (
        await api.get<Page<Session>>('/pos/sessions', {
          params: { register_id: registerId, status: 'open', limit: 1 },
        })
      ).data
      return page.items[0] ?? null
    },
    enabled: Boolean(registerId),
  })
}

/** The register's last closed shift, or null: its left_cash is what the drawer should hold now. */
export async function fetchLastClosedSession(registerId: string): Promise<Session | null> {
  const page = (
    await api.get<Page<Session>>('/pos/sessions', { params: { register_id: registerId, status: 'closed', limit: 1 } })
  ).data
  return page.items[0] ?? null
}

/** Never cached: another device may have closed a shift since. */
export function useLastClosedSession(registerId: string) {
  return useQuery({
    queryKey: posKeys.lastClosed(registerId),
    queryFn: () => fetchLastClosedSession(registerId),
    // a failed first load would go back to "pending" on focus and take the typed sum with it
    refetchOnWindowFocus: (q) => q.state.status === 'success',
    refetchOnReconnect: (q) => q.state.status === 'success',
    staleTime: 0,
    gcTime: 0,
  })
}

/** `fresh`: read again whenever it is first needed (cash is about to leave the drawer; another till may have moved it). */
export function useSessionSummary(sessionId: string | undefined, enabled = true, fresh = false) {
  return useQuery({
    queryKey: posKeys.summary(sessionId ?? ''),
    queryFn: async () => (await api.get<SessionSummary>(`/pos/sessions/${sessionId}`)).data,
    enabled: Boolean(sessionId) && enabled,
    ...(fresh && { staleTime: 0 }),
  })
}

/** `onOpened` runs BEFORE the shift reaches the cache (which unmounts the form together with its own callbacks). */
export function useOpenSessionMutation(registerId: string, onOpened: (s: Session) => void) {
  const qc = useQueryClient()
  return useMutation({
    meta: { quietError: true }, // said by the form: "already open" is no failure, the page moves on to that shift
    /** Without opening_cash the server takes what the drawer should hold (left_cash + treasury moves since). */
    mutationFn: async (body: { opening_cash?: string; opening_note?: string }) =>
      (await api.post<Session>('/pos/sessions', { register_id: registerId, ...body })).data,
    onSuccess: (s) => {
      onOpened(s)
      qc.setQueryData(posKeys.openSession(registerId), s)
    },
  })
}

export function useCashMove(sessionId: string) {
  const qc = useQueryClient()
  return useMutation({
    // counter_account has a server default (5011 safe); openapi-typescript marks defaulted fields as required
    mutationFn: (body: Omit<CashMoveIn, 'counter_account'> & { counter_account?: string }) =>
      api.post(`/pos/sessions/${sessionId}/cash`, body),
    // after a refusal too: "not enough cash in the till" must stand next to the current sum
    onSettled: () => qc.invalidateQueries({ queryKey: posKeys.summary(sessionId) }),
  })
}

/** The Z report is handed to `onClosed` BEFORE the open-session query refetches (which unmounts the form). */
export function useCloseSession(registerId: string, sessionId: string, onClosed: (z: SessionSummary) => void) {
  const qc = useQueryClient()
  return useMutation({
    // left_cash always goes: without it nothing is handed over to the safe and the next opening is not compared
    // expected_cash_seen: the sum the cashier confirmed against; a payment that landed since stops the closing (409)
    mutationFn: async (body: { counted_cash: string; left_cash: string; expected_cash_seen: string; note?: string }) =>
      (await api.post<SessionSummary>(`/pos/sessions/${sessionId}/close`, body)).data,
    onSuccess: async (z) => {
      onClosed(z)
      qc.setQueryData(posKeys.openSession(registerId), null)
      await qc.invalidateQueries({ queryKey: posKeys.openSession(registerId) })
    },
    // the refusal may be about new money in the shift: the form must show the current sum next to it
    onError: () => qc.invalidateQueries({ queryKey: posKeys.summary(sessionId) }),
  })
}

/** Name / SKU / barcode search with the branch price. */
export function useVariantSearch(branchId: string | undefined, q: string) {
  return useQuery({
    queryKey: posKeys.variants(branchId ?? '', q),
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Variant>>('/catalog/variants', {
          params: { q, branch_id: branchId, limit: 20 },
          signal,
        })
      ).data.items,
    enabled: Boolean(branchId) && q.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  })
}

const VARIANTS_PAGE = 20

/** The same search page by page, for the lists that grow as they are scrolled. */
export function useVariantPages(branchId: string, q: string) {
  return useInfiniteQuery({
    queryKey: [...posKeys.variants(branchId, q), 'pages'] as const,
    queryFn: async ({ pageParam, signal }) =>
      (
        await api.get<Page<Variant>>('/catalog/variants', {
          params: { q, branch_id: branchId, limit: VARIANTS_PAGE, offset: pageParam },
          signal,
        })
      ).data,
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    enabled: q.length >= 2,
    staleTime: 60_000,
  })
}

/** Where the next page starts; undefined = that was the last one. */
function nextOffset(last: Page<unknown>) {
  const next = last.offset + last.items.length
  return last.items.length > 0 && next < last.total ? next : undefined
}

/** Scanner: an exact barcode, or null when unknown (404). */
export async function variantByBarcode(code: string, branchId: string): Promise<Variant | null> {
  try {
    return (await api.get<Variant>(`/catalog/barcode/${encodeURIComponent(code)}`, { params: { branch_id: branchId } }))
      .data
  } catch (err) {
    if (httpStatus(err) === 404) return null
    throw err
  }
}

/** On-hand quantity per variant in the branch (sellable internal locations). */
export function useAvailability(branchId: string | undefined, variantIds: readonly string[], enabled = true) {
  return useQuery({
    ...availability(branchId, variantIds),
    enabled: enabled && Boolean(branchId) && variantIds.length > 0,
    placeholderData: keepPreviousData,
  })
}

/** Stock of a growing list: one request per page, so what is already known is not asked for again. */
export function useStockPages(branchId: string, pages: readonly (readonly string[])[], enabled: boolean) {
  return useQueries({
    queries: pages.map((ids) => ({ ...availability(branchId, ids), enabled: enabled && ids.length > 0 })),
  })
}

function availability(branchId: string | undefined, variantIds: readonly string[]) {
  const ids = [...new Set(variantIds)].sort()
  return queryOptions({
    queryKey: posKeys.availability(branchId ?? '', ids),
    queryFn: async () =>
      (
        await api.get<Record<string, string>>('/stock/availability', {
          params: { branch_id: branchId, variant_ids: ids },
          paramsSerializer: { indexes: null }, // variant_ids=a&variant_ids=b (FastAPI list query)
        })
      ).data,
  })
}

export function useCustomerSearch(q: string) {
  return useQuery({
    queryKey: posKeys.customers(q),
    queryFn: async ({ signal }) =>
      (await api.get<Page<Customer>>('/customers', { params: { q, limit: 10 }, signal })).data.items,
    enabled: q.length >= 2,
    placeholderData: keepPreviousData,
  })
}

/** Open pre-orders of the selected customer in this branch (so the cashier spots waiting orders immediately). */
export function useCustomerOpenPreorders(branchId: string, customerId: string | null) {
  return useQuery({
    queryKey: [...posKeys.orders, 'customer-open-preorders', branchId, customerId ?? ''],
    queryFn: async ({ signal }) => {
      const items = (
        await api.get<Page<Order>>('/pos/orders', {
          params: { branch_id: branchId, customer_id: customerId, preorder: true, limit: 20 },
          signal,
        })
      ).data.items
      return items.filter((o) => o.status === 'preorder_open' || o.status === 'preorder_ready')
    },
    enabled: Boolean(branchId && customerId),
  })
}

export interface DraftInput {
  sessionId: string
  customerId: string | null
  sellerId?: string | null
  doctorId: string | null
  masterId: string | null
  diagnosisType: DiagnosisType | null
  examIds: string[]
  note: string | null
  expectedDate: string | null
  lines: LineIn[]
}

/** Save and pay share this key: while either runs, the sale screen is locked (useIsMutating). */
export const checkoutKey = ['pos', 'checkout'] as const

async function getOrder(orderId: string): Promise<Order> {
  return (await api.get<Order>(`/pos/orders/${orderId}`)).data
}

/** Creates the draft order, or rewrites the existing draft's lines/customer (server prices are authoritative). */
export function useSaveDraft(sessionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: checkoutKey,
    // after an error too: a 409 "exam linked elsewhere" must show which exam is taken now
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: posKeys.drafts(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.held(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.orders }),
        qc.invalidateQueries({ queryKey: ['pos', 'exams'] }),
      ]),
    mutationFn: async ({ draftId, input }: { draftId: string | null; input: DraftInput }) => {
      // all fields every time: a PATCH must also clear a doctor or prescription the cashier removed
      // (seller_id is sent only when known, so an omitted seller never wipes the server's default cashier)
      const body = {
        customer_id: input.customerId,
        ...(input.sellerId ? { seller_id: input.sellerId } : {}),
        doctor_id: input.doctorId,
        master_id: input.masterId,
        diagnosis_type: input.diagnosisType,
        exam_ids: input.examIds,
        note: input.note,
        expected_date: input.expectedDate,
        lines: input.lines,
      }
      if (draftId) return (await api.patch<Order>(`/pos/orders/${draftId}`, body)).data
      return (await api.post<Order>('/pos/orders', { session_id: input.sessionId, ...body })).data
    },
  })
}

/**
 * Pays the draft. If the request fails (timeout, dropped connection, 409), the order is re-read: when the server
 * did commit the payment, that is a success. The cashier must never be asked to take the money twice.
 */
export function usePayOrder(sessionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: checkoutKey,
    mutationFn: async ({ orderId, payments }: { orderId: string; payments: PayLine[] }) => {
      try {
        return (await api.post<Order>(`/pos/orders/${orderId}/pay`, { session_id: sessionId, payments })).data
      } catch (err) {
        const s = httpStatus(err)
        if (s === undefined || s === 409 || s >= 500) {
          const order = await getOrder(orderId).catch(() => null)
          if (order?.status === 'paid') return order
        }
        throw err
      }
    },
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: posKeys.summary(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.drafts(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.held(sessionId) }),
        qc.invalidateQueries({ queryKey: ['pos', 'availability'] }), // stock just changed
        qc.invalidateQueries({ queryKey: posKeys.orders }), // a pre-order paid from the orders tab
        qc.invalidateQueries({ queryKey: ['pos', 'debt'] }), // a nasiya sale raised the customer's debt
        qc.invalidateQueries({ queryKey: ['pos', 'exams'] }), // the linked exam now belongs to this order
      ])
    },
  })
}

/** After a failed draft save: the draft's real state (paid elsewhere / gone), or null when unknown. */
export async function draftState(orderId: string): Promise<Order | null> {
  return getOrder(orderId).catch(() => null)
}

export function receiptUrl(orderId: string): string {
  return `/api/v1/pos/orders/${orderId}/receipt`
}

/** Unfinished (draft) orders of the session: they block closing it until paid or cancelled. */
export function useSessionDrafts(sessionId: string) {
  return useQuery({
    queryKey: posKeys.drafts(sessionId),
    queryFn: async () =>
      (
        await api.get<Page<Order>>('/pos/orders', {
          params: { session_id: sessionId, status: 'draft', limit: 100 },
        })
      ).data,
  })
}

export interface OrderFeed {
  session_id?: string
  branch_id?: string
  status?: Order['status']
  q?: string
}

/** Orders as one growing list, newest first, from every device: the lists on the phone. */
export function useOrderFeed({ q, ...filter }: OrderFeed) {
  const params = { ...filter, q: q ? searchText(q) : undefined }
  return useInfiniteQuery({
    queryKey: [...posKeys.orders, 'feed', params] as const,
    queryFn: async ({ pageParam, signal }) =>
      (
        await api.get<Page<Order>>('/pos/orders', {
          params: { ...params, limit: ORDERS_PAGE, offset: pageParam },
          signal,
        })
      ).data,
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    // a new sale between two page loads shifts the rows: keep the first copy
    select: (data) => [...new Map(data.pages.flatMap((p) => p.items).map((o) => [o.id, o])).values()],
    staleTime: 0,
    refetchOnWindowFocus: true, // the phone was in a pocket: the till may have sold since
  })
}

/** Cancels an unpaid draft (a sale the customer walked away from). */
export function useCancelDraft(sessionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: checkoutKey,
    mutationFn: async (orderId: string) => (await api.post<Order>(`/pos/orders/${orderId}/cancel`)).data,
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: posKeys.drafts(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.held(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.orders }),
        qc.invalidateQueries({ queryKey: ['pos', 'exams'] }), // cancelling frees its exams
      ]),
  })
}

/** Held carts parked in this session (oldest first, shared by all cashiers of the branch/till). */
export function useHeldOrders(sessionId: string, enabled = true) {
  return useQuery({
    queryKey: posKeys.held(sessionId),
    queryFn: async ({ signal }) =>
      (await api.get<Order[]>(`/pos/sessions/${sessionId}/held`, { signal })).data,
    enabled: enabled && Boolean(sessionId),
    staleTime: 0,
  })
}

/** Parks a draft order on hold with an optional cashier label. */
export function useHoldOrder(sessionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: checkoutKey,
    mutationFn: async ({ orderId, label }: { orderId: string; label?: string }) =>
      (
        await api.post<Order>(`/pos/orders/${orderId}/hold`, {
          label: label?.trim() || null,
        })
      ).data,
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: posKeys.held(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.drafts(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.orders }),
      ]),
  })
}

/** Takes a held order back to continue ringing it up (409 if another cashier resumed it first). */
export function useResumeOrder(sessionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: checkoutKey,
    meta: { quietError: true }, // said by useResumeCart: a 409 means another cashier has the cart
    mutationFn: async (orderId: string) => (await api.post<Order>(`/pos/orders/${orderId}/resume`)).data,
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: posKeys.held(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.drafts(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.orders }),
      ]),
  })
}

// ---- orders after the sale: pre-orders, delivery, refunds, customer debt

export interface OrderFilter {
  branchId: string
  q: string
  view: 'all' | 'preorders'
  customerId?: string
  dateFrom?: string
  dateTo?: string
  methodId?: string
  doctorId?: string
  masterId?: string
  hasNote?: boolean
  hasDebt?: boolean
  offset: number
}

export const ORDERS_PAGE = 20

/** Orders of the till's branch, newest first (a cashier without pos.order.read_all sees only their own). */
export function useOrders(f: OrderFilter) {
  return useQuery({
    queryKey: posKeys.orderList(f),
    placeholderData: keepPreviousData,
    staleTime: 0, // another till may have just paid, delivered or refunded
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<Order>>('/pos/orders', {
          signal,
          params: {
            branch_id: f.branchId,
            q: searchText(f.q) || undefined,
            customer_id: f.customerId || undefined,
            preorder: f.view === 'preorders' || undefined,
            date_from: f.dateFrom || undefined,
            date_to: f.dateTo || undefined,
            method_id: f.methodId || undefined,
            doctor_id: f.doctorId || undefined,
            master_id: f.masterId || undefined,
            has_note: f.hasNote,
            has_debt: f.hasDebt,
            limit: ORDERS_PAGE,
            offset: f.offset,
          },
        })
      ).data,
  })
}

export function useOrder(orderId: string | null) {
  return useQuery({
    queryKey: posKeys.order(orderId ?? ''),
    queryFn: () => getOrder(orderId ?? ''),
    enabled: orderId !== null,
    staleTime: 0,
  })
}

export type OrderAction =
  | { kind: 'ready' }
  | { kind: 'deliver' }
  | { kind: 'deposit'; method_id: string; amount: string }
  | { kind: 'cancel'; method_id?: string }
  | { kind: 'refund'; method_id: string; reason: string; lines: { line_id: string; qty: string }[] }

/** Body of each action; the server checks every rule again (status, limits, permissions). */
function actionRequest(sessionId: string, a: OrderAction): [string, unknown] {
  switch (a.kind) {
    case 'ready':
      return ['ready', undefined]
    case 'deliver':
      return ['deliver', { lines: [] }]
    case 'deposit':
      return ['deposit', { session_id: sessionId, method_id: a.method_id, amount: a.amount }]
    case 'cancel':
      return ['cancel', a.method_id ? { session_id: sessionId, method_id: a.method_id } : undefined]
    case 'refund':
      return ['refund', { session_id: sessionId, method_id: a.method_id, reason: a.reason || null, lines: a.lines }]
  }
}

const ambiguous = (s: number | undefined) => s === undefined || s >= 500

function returnedSoFar(o: Order): bigint {
  return o.lines.reduce((sum, l) => sum + toMilli(l.qty_returned), 0n)
}

/**
 * Did an action whose answer was lost land after all? Re-reads the order: a change that is there counts as success,
 * no change means it is safe to try again, and an unreadable state is UncertainResult (never a blind retry).
 */
async function settle(before: Order, action: OrderAction, err: unknown): Promise<Order> {
  const s = httpStatus(err)
  const money = action.kind === 'deposit' || action.kind === 'cancel' || action.kind === 'refund'
  if (!money || !(ambiguous(s) || (action.kind === 'cancel' && s === 409))) throw err
  const now = await getOrder(before.id).catch(() => null)
  if (now === null) throw new UncertainResult()
  if (action.kind === 'deposit' && toTiyin(now.deposit_total) > toTiyin(before.deposit_total)) return now
  if (action.kind === 'cancel' && now.status === 'cancelled') return now
  if (action.kind === 'refund' && returnedSoFar(now) > returnedSoFar(before)) {
    const ret = await api
      .get<Page<Order>>('/pos/orders', { params: { return_of_id: before.id, limit: 1 } })
      .then((r) => r.data.items[0] ?? null)
      .catch(() => null)
    if (ret) return ret
    throw new UncertainResult()
  }
  throw err
}

/** A cash payout bigger than what is in the drawer: how much the safe must bring first; null for any other error. */
function cashShort(err: unknown): bigint | null {
  const d = errorDetails(err)
  if (httpStatus(err) !== 422 || d.field !== 'cash' || typeof d.short !== 'string' || !isDecimal(d.short)) return null
  const drawer = typeof d.in_drawer === 'string' && isDecimal(d.in_drawer) ? toTiyin(d.in_drawer) : 0n
  return toTiyin(d.short) + (drawer < 0n ? -drawer : 0n) // `short` counts a negative drawer as an empty one
}

export interface FromSafe {
  /** May `short` tiyin be brought into the drawer from the safe? */
  agree: (short: bigint) => Promise<boolean>
  brought: (short: bigint) => void
}

/** Sends a payout; when the drawer is short of cash and the cashier agrees, brings it from the safe and sends again. */
async function payOut(sessionId: string, order: Order, action: OrderAction, send: () => Promise<Order>, safe?: FromSafe) {
  try {
    return await send()
  } catch (err) {
    const short = cashShort(err)
    if (short === null || !safe || !(await safe.agree(short))) return settle(order, action, err)
    let lost: Error | null = null
    try {
      const body = { direction: 'in', amount: fromTiyin(short), reason: `Qaytarish uchun seyfdan: ${order.number}` }
      await api.post(`/pos/sessions/${sessionId}/cash`, body)
      safe.brought(short)
    } catch (e) {
      if (!ambiguous(httpStatus(e))) throw e
      lost = e as Error // may have landed: the payout itself tells, never a second cash-in
    }
    try {
      return await send()
    } catch (again) {
      if (lost !== null && cashShort(again) !== null) throw lost // it did not land: safe to start over
      return settle(order, action, again)
    }
  }
}

/**
 * Actions on an existing order. Returns the affected order (for a refund: the new return order). Lost answers of
 * money actions are settled by re-reading, so the cashier is never led to pay out or take money twice.
 */
export function useOrderAction(sessionId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: checkoutKey,
    mutationFn: ({ order, action, safe }: { order: Order; action: OrderAction; safe?: FromSafe }) => {
      const [path, body] = actionRequest(sessionId, action)
      const send = async () => (await api.post<Order>(`/pos/orders/${order.id}/${path}`, body)).data
      return payOut(sessionId, order, action, send, safe)
    },
    // also after an error: what the screen shows must be the server's state before anything is tried again
    onSettled: async (_res, _err, { order }) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: posKeys.orders }),
        qc.invalidateQueries({ queryKey: posKeys.summary(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.drafts(sessionId) }),
        qc.invalidateQueries({ queryKey: posKeys.held(sessionId) }),
        qc.invalidateQueries({ queryKey: ['pos', 'availability'] }),
        order.customer_id ? qc.invalidateQueries({ queryKey: posKeys.debt(order.customer_id) }) : null,
      ])
    },
  })
}

async function getDebt(customerId: string): Promise<Debt> {
  return (await api.get<Debt>(`/pos/customers/${customerId}/debt`)).data
}

export function useCustomerDebt(customerId: string | null) {
  return useQuery({
    queryKey: posKeys.debt(customerId ?? ''),
    queryFn: () => getDebt(customerId ?? ''),
    enabled: customerId !== null,
    staleTime: 0, // read fresh whenever the customer is picked: money is taken against it
  })
}

/** The customer pays off their nasiya debt (not tied to one order). A lost answer is settled by re-reading the debt. */
export function usePayDebt(sessionId: string, customerId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { method_id: string; amount: string; owedBefore: bigint }) => {
      try {
        return (
          await api.post<Payment>(`/pos/customers/${customerId}/pay-debt`, {
            session_id: sessionId,
            method_id: v.method_id,
            amount: v.amount,
          })
        ).data
      } catch (err) {
        if (!ambiguous(httpStatus(err))) throw err
        const now = await getDebt(customerId).catch(() => null)
        if (now === null) throw new UncertainResult()
        if (toTiyin(now.debt) <= v.owedBefore - toTiyin(v.amount)) return null // it did go through
        throw err
      }
    },
    onSettled: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: posKeys.debt(customerId) }),
        qc.invalidateQueries({ queryKey: ['pos', 'customers-summary'] }), // the list of debtors
        qc.invalidateQueries({ queryKey: posKeys.summary(sessionId) }),
      ]),
  })
}

// ---- referring doctor and the customer's eye exams (prescriptions) for a glasses sale

/** Active doctors who work with this branch. */
export function useDoctors(branchId: string) {
  return useQuery({
    queryKey: posKeys.doctors(branchId),
    queryFn: async () => (await api.get<Doctor[]>('/doctors', { params: { branch_id: branchId } })).data,
  })
}

/** The customer's exams, newest first (cancelled ones left out: they are not a prescription). */
export function useCustomerExams(customerId: string | null) {
  return useQuery({
    queryKey: posKeys.exams(customerId ?? ''),
    queryFn: async () =>
      (await api.get<Exam[]>(`/customers/${customerId}/exams`)).data.filter((e) => e.status !== 'cancelled'),
    enabled: customerId !== null,
    staleTime: 0, // another till may have just linked one
  })
}

export function examPrintUrl(examId: string): string {
  return `/api/v1/exams/${examId}/print`
}

// ---- admin: change doctor / seller / diagnosis type of a finished order (commission is recalculated by the backend)

export type OrderMetaIn = Schemas['OrderMetaIn']

export function useUpdateOrderMeta(orderId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: OrderMetaIn) => (await api.patch<Order>(`/pos/orders/${orderId}/meta`, body)).data,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: posKeys.orders })
    },
  })
}

export type PaymentCorrectIn = Schemas['PaymentCorrectIn']

export type OrderGroup = Schemas['OrderGroup']
export type PaymentGroup = Schemas['PaymentGroup']
export type CustomerTotals = Schemas['CustomerTotals']

export function useOrderGroups(groupBy: string, f: Omit<OrderFilter, 'offset'>, enabled = true) {
  return useQuery({
    queryKey: ['pos', 'order-groups', groupBy, f] as const,
    enabled: enabled && Boolean(groupBy),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<OrderGroup[]>('/pos/orders/summary', {
          signal,
          params: {
            group_by: groupBy,
            branch_id: f.branchId,
            q: searchText(f.q) || undefined,
            customer_id: f.customerId || undefined,
            preorder: f.view === 'preorders' || undefined,
            date_from: f.dateFrom || undefined,
            date_to: f.dateTo || undefined,
            method_id: f.methodId || undefined,
            doctor_id: f.doctorId || undefined,
            master_id: f.masterId || undefined,
            has_note: f.hasNote,
            has_debt: f.hasDebt,
          },
        })
      ).data,
  })
}

export function usePaymentGroups(
  groupBy: string,
  f: { branchId: string; dateFrom?: string; dateTo?: string; methodId?: string; q?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: ['pos', 'payment-groups', groupBy, f] as const,
    enabled: enabled && Boolean(groupBy),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<PaymentGroup[]>('/pos/payments/groups', {
          signal,
          params: {
            group_by: groupBy,
            branch_id: f.branchId,
            date_from: f.dateFrom || undefined,
            date_to: f.dateTo || undefined,
            method_id: f.methodId || undefined,
            q: searchText(f.q) || undefined,
          },
        })
      ).data,
  })
}

export const CUSTOMERS_SUMMARY_PAGE = 30

export function useCustomerTotals(
  f: { branchId: string; q?: string; inDebt?: boolean; offset: number },
  enabled = true,
) {
  return useQuery({
    queryKey: ['pos', 'customers-summary', f] as const,
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) =>
      (
        await api.get<Page<CustomerTotals>>('/pos/customers/summary', {
          signal,
          params: {
            branch_id: f.branchId,
            q: searchText(f.q) || undefined,
            in_debt: f.inDebt ? true : undefined,
            limit: CUSTOMERS_SUMMARY_PAGE,
            offset: f.offset,
          },
        })
      ).data,
  })
}

export function useCorrectPayment(orderId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: PaymentCorrectIn) =>
      (await api.post<Order>(`/pos/orders/${orderId}/payments/correct`, body)).data,
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: posKeys.orders }),
        qc.invalidateQueries({ queryKey: ['sales'] }),
        qc.invalidateQueries({ queryKey: ['pos', 'session'] }),
      ])
    },
  })
}
