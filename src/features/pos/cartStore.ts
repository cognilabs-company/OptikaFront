import { create } from 'zustand'

import type { Customer, DiagnosisType, Order, Variant } from '@/api/types'
import { onIdentityChange } from '@/lib/identity'
import { lineDiscount, lineDiscountField } from '@/features/pos/discount'
import { addQty, fromTiyin } from '@/lib/money'

/** Which discount field the cashier typed; the other two are computed from it (see `discount.ts`). */
export type DiscountBy = 'pct' | 'amount' | 'final'

export interface CartLine {
  key: string // variant id: one line per variant
  variant: Pick<Variant, 'id' | 'name' | 'combination' | 'barcode' | 'price' | 'uom'> & {
    thumb_url?: string | null
  }
  qty: string
  discountBy: DiscountBy
  discount: string // as typed: a percentage, a sum off the line, or the line's final sum
}

/**
 * The sale being rung up (UI state, not persisted: it survives switching screens, not a reload).
 * `draft` is the server's draft order once the cashier went to payment; `draftOf` is the cart it was built from,
 * so an edit after that is detected and the draft is rewritten (PATCH) instead of paying stale lines.
 */
interface CartState {
  sessionId: string | null
  lines: CartLine[]
  customer: Customer | null
  sellerId: string | null // salesperson on receipt & commission (defaults to current cashier)
  doctorId: string | null // referring doctor (commission)
  masterId: string | null // workshop master/technician (commission)
  diagnosis: DiagnosisType | null
  examIds: string[] // the customer's prescriptions this sale is made by
  note: string // optional sale note (e.g. reason for free item / discount)
  expectedDate: string // optional ready/due date for workshop (YYYY-MM-DD)
  draft: Order | null
  draftOf: string | null
  done: Order | null
  saleNo: number // bumped on "Yangi sotuv": the search field takes focus for the next scan
  bind: (sessionId: string) => void
  add: (v: CartLine['variant']) => void
  setQty: (key: string, qty: string) => void
  setDiscount: (key: string, by: DiscountBy, value: string) => void
  /** Many lines at once (a discount on the whole receipt, spread over the lines). */
  setDiscounts: (amounts: Record<string, string>) => void
  /** Clear discounts on all cart lines at once. */
  clearDiscounts: () => void
  remove: (key: string) => void
  setCustomer: (c: Customer | null) => void
  setSeller: (sellerId: string | null) => void
  setDoctor: (doctorId: string | null, diagnosis: DiagnosisType | null) => void
  setMaster: (masterId: string | null) => void
  toggleExam: (examId: string, on: boolean) => void
  setNote: (note: string) => void
  setExpectedDate: (expectedDate: string) => void
  setDraft: (o: Order, of: string) => void
  dropDraft: () => void
  finish: (o: Order) => void
  reset: () => void
  /** Replace the cart with items from a refunded order so the cashier can ring it up again. */
  loadLines: (lines: CartLine[], meta?: { customer?: Customer | null; sellerId?: string | null; doctorId?: string | null; masterId?: string | null; diagnosis?: DiagnosisType | null; note?: string; expectedDate?: string }) => void
  /** Atomically restore a resumed held order along with its server draft & signature. */
  restoreCart: (
    lines: CartLine[],
    meta: {
      customer: Customer | null
      sellerId: string | null
      doctorId: string | null
      masterId: string | null
      diagnosis: DiagnosisType | null
      examIds: string[]
      note: string
      expectedDate: string
    },
    draft: Order,
    draftOf: string,
  ) => void
}

const empty = {
  lines: [],
  customer: null,
  sellerId: null,
  doctorId: null,
  masterId: null,
  diagnosis: null,
  examIds: [],
  note: '',
  expectedDate: '',
  draft: null,
  draftOf: null,
  done: null,
}

export const useCart = create<CartState>()((set) => ({
  sessionId: null,
  saleNo: 0,
  ...empty,
  bind: (sessionId) => set((s) => (s.sessionId === sessionId ? s : { sessionId, ...empty })),
  add: (variant) =>
    set((s) => {
      const existing = s.lines.find((l) => l.key === variant.id)
      if (existing) {
        const qty = addQty(existing.qty, 1)
        if (qty === null) return s // invalid qty typed: leave it for the cashier to fix
        return { lines: s.lines.map((l) => (l.key === variant.id ? { ...l, qty } : l)), done: null }
      }
      return {
        lines: [...s.lines, { key: variant.id, variant, qty: '1', discountBy: 'pct', discount: '0' }],
        done: null,
      }
    }),
  // a line priced by its final sum keeps its discount (not the final sum) when the qty changes: 2 × 320 000 with
  // "final 300 000" typed must not silently become a 340 000 discount
  setQty: (key, qty) =>
    set((s) => ({
      lines: s.lines.map((l) => {
        if (l.key !== key) return l
        const d = l.discountBy === 'final' ? lineDiscount(l) : null
        return d ? { ...l, qty, discountBy: 'amount', discount: fromTiyin(d.amount) } : { ...l, qty }
      }),
    })),
  setDiscount: (key, discountBy, discount) =>
    set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, discountBy, discount } : l)) })),
  setDiscounts: (amounts) =>
    set((s) => ({
      lines: s.lines.map((l) =>
        l.key in amounts ? { ...l, discountBy: 'amount', discount: amounts[l.key] ?? '0' } : l,
      ),
    })),
  clearDiscounts: () =>
    set((s) => ({
      lines: s.lines.map((l) => ({ ...l, discountBy: 'pct', discount: '0' })),
    })),
  remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key) })),
  // exams belong to a customer: another customer means none of them is linked any more
  setCustomer: (customer) => set((s) => ({ customer, examIds: customer?.id === s.customer?.id ? s.examIds : [] })),
  setSeller: (sellerId) => set({ sellerId }),
  // a referral always has a type: "retsept" unless said otherwise (the select never shows what isn't sent)
  setDoctor: (doctorId, diagnosis) => set({ doctorId, diagnosis: doctorId ? (diagnosis ?? 'retsept') : null }),
  setMaster: (masterId) => set({ masterId }),
  toggleExam: (examId, on) =>
    set((s) => ({ examIds: on ? [...new Set([...s.examIds, examId])] : s.examIds.filter((x) => x !== examId) })),
  setNote: (note) => set({ note }),
  setExpectedDate: (expectedDate) => set({ expectedDate }),
  setDraft: (draft, draftOf) => set({ draft, draftOf }),
  dropDraft: () => set({ draft: null, draftOf: null }),
  finish: (done) => set({ ...empty, done }),
  reset: () => set((s) => ({ ...empty, saleNo: s.saleNo + 1 })),
  loadLines: (lines, meta) =>
    set((s) => ({
      ...empty,
      lines,
      customer: meta?.customer ?? null,
      sellerId: meta?.sellerId ?? null,
      doctorId: meta?.doctorId ?? null,
      masterId: meta?.masterId ?? null,
      diagnosis: meta?.diagnosis ?? null,
      note: meta?.note ?? '',
      expectedDate: meta?.expectedDate ?? '',
      saleNo: s.saleNo + 1,
    })),
  restoreCart: (lines, meta, draft, draftOf) =>
    set((s) => ({
      ...empty,
      lines,
      customer: meta.customer,
      sellerId: meta.sellerId,
      doctorId: meta.doctorId,
      masterId: meta.masterId,
      diagnosis: meta.diagnosis,
      examIds: meta.examIds,
      note: meta.note,
      expectedDate: meta.expectedDate,
      draft,
      draftOf,
      saleNo: s.saleNo + 1,
    })),
}))

/** What the server would get: compared with `draftOf` to know whether the draft is stale. */
export function cartSignature(
  s: Pick<CartState, 'lines' | 'customer' | 'sellerId' | 'doctorId' | 'masterId' | 'diagnosis' | 'examIds' | 'note' | 'expectedDate'>,
): string {
  return JSON.stringify([
    s.customer?.id ?? null,
    s.sellerId,
    s.doctorId,
    s.masterId,
    s.diagnosis,
    [...s.examIds].sort(),
    s.note.trim(),
    s.expectedDate,
    s.lines.map((l) => [l.key, l.qty, lineDiscountField(l)]), // the effective discount, not which field was typed
  ])
}

// cart and customer PII belong to the person ringing up the sale
onIdentityChange(() => useCart.setState({ sessionId: null, ...empty }))
