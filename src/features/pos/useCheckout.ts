import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { useMe } from '@/api/auth'
import { errorMessage, httpStatus } from '@/api/errors'
import {
  type DraftInput,
  draftState,
  useCancelDraft,
  useHoldOrder,
  useOrderAction,
  usePayOrder,
  useSaveDraft,
} from '@/api/pos'
import type { Order, PayLine, Session } from '@/api/types'
import { lineIsValid } from '@/features/pos/cartRules'
import { cartSignature, useCart } from '@/features/pos/cartStore'
import { lineDiscount, lineDiscountField, lineGross } from '@/features/pos/discount'
import { formatQty } from '@/lib/format'
import { sumQtys } from '@/lib/money'
import { toast } from '@/lib/toast'

/** The picked methods, in the order they were picked, and the sums typed for them. */
export interface Chosen {
  ids: string[]
  amounts: Record<string, string>
}

/**
 * The cart's way to a paid sale, shared by the till's screen and the phone (the staff Mini App).
 *
 * Two steps: `toPayment` saves the cart as a server draft (server prices and totals are authoritative), then `payDraft`
 * pays exactly the draft's due amount. Editing the cart afterwards makes the draft stale (`fresh` is false): it is
 * rewritten (PATCH) before paying, so stale lines are never paid.
 */
export function useCheckout(session: Session) {
  const me = useMe()
  const cart = useCart(
    useShallow((s) => ({
      lines: s.lines,
      customer: s.customer,
      sellerId: s.sellerId,
      doctorId: s.doctorId,
      masterId: s.masterId,
      diagnosis: s.diagnosis,
      examIds: s.examIds,
      note: s.note,
      expectedDate: s.expectedDate,
      draft: s.draft,
      draftOf: s.draftOf,
      done: s.done,
    })),
  )
  const { lines, customer, note, draft } = cart
  const setDraft = useCart((s) => s.setDraft)
  const dropDraft = useCart((s) => s.dropDraft)
  const finish = useCart((s) => s.finish)
  const reset = useCart((s) => s.reset)
  const save = useSaveDraft(session.id)
  const cancel = useCancelDraft(session.id)
  const hold = useHoldOrder(session.id)
  const pay = usePayOrder(session.id)
  const deposit = useOrderAction(session.id)
  const [holdError, setHoldError] = useState<string | null>(null)
  // how this draft was being paid: a cart edited after "To'lovga o'tish" must not lose the chosen method
  const [kept, setKept] = useState<{ draftId: string; chosen: Chosen } | null>(null)

  const signature = cartSignature(cart)
  const fresh = draft !== null && cart.draftOf === signature
  const cartOk = lines.length > 0 && lines.every(lineIsValid)
  const validLines = lines.filter(lineIsValid)
  const total = validLines.reduce((sum, l) => sum + (lineDiscount(l)?.net ?? 0n), 0n)
  const gross = validLines.reduce((sum, l) => sum + lineGross(l), 0n)
  const needNote = cartOk && gross > 0n && total === 0n && !note.trim()

  /** A new sale: the cart and every trace of the last one. */
  const next = () => {
    save.reset()
    pay.reset()
    deposit.reset()
    cancel.reset()
    hold.reset()
    setHoldError(null)
    setKept(null)
    reset()
  }

  // 409/404 on the draft: it is no longer a draft. Paid (e.g. a retried request) = done; else start over.
  const reconcile = async (err: unknown) => {
    const s = httpStatus(err)
    if (!draft || (s !== 409 && s !== 404)) return
    const real = await draftState(draft.id)
    if (real?.status === 'paid') finish(real)
    else if (real === null || real.status !== 'draft') dropDraft()
  }

  /** The customer walked away: empty the cart and cancel the server draft (else it blocks closing the shift). */
  const abandon = (onGone: () => void) => {
    const gone = () => {
      next()
      onGone()
    }
    if (draft) cancel.mutate(draft.id, { onSuccess: gone, onError: (err) => void reconcile(err) })
    else gone()
  }

  const input: DraftInput = {
    sessionId: session.id,
    customerId: customer?.id ?? null,
    sellerId: cart.sellerId ?? me.data?.employee_id ?? null,
    doctorId: cart.doctorId,
    masterId: cart.masterId,
    diagnosisType: cart.diagnosis,
    examIds: cart.examIds,
    note: note.trim() || null,
    expectedDate: cart.expectedDate || null,
    lines: lines.map((l) => ({ variant_id: l.key, qty: l.qty, ...lineDiscountField(l) })),
  }

  const toPayment = (onSaved?: () => void) => {
    pay.reset() // an old payment error belongs to the old draft contents
    save.mutate(
      { draftId: draft?.id ?? null, input },
      {
        onSuccess: (order) => {
          setDraft(order, signature)
          onSaved?.()
        },
        onError: (err) => void reconcile(err),
      },
    )
  }

  /** Parks the cart (saved first when it is new or changed). False: it stays here, `holdError` says why. */
  const holdCart = async (label: string): Promise<boolean> => {
    setHoldError(null)
    try {
      let orderId = draft?.id
      if (!fresh || !orderId) {
        const saved = await save.mutateAsync({ draftId: draft?.id ?? null, input })
        setDraft(saved, signature)
        orderId = saved.id
      }
      await hold.mutateAsync({ orderId, label })
      toast.success("Savat kutishga qo'yildi")
      next()
      return true
    } catch (err) {
      await reconcile(err)
      setHoldError(errorMessage(err))
      return false
    }
  }

  const payDraft = (order: Order, payments: PayLine[]) =>
    pay.mutate(
      { orderId: order.id, payments },
      {
        onSuccess: (r) => {
          toast.success(`To'lov qabul qilindi: ${r.number}`)
          finish(r)
        },
      },
    )

  const takeDeposit = (order: Order, v: { method_id: string; amount: string }) =>
    deposit.mutate(
      { order, action: { kind: 'deposit', ...v } },
      {
        onSuccess: (r) => {
          toast.success(`Depozit qabul qilindi: ${r.number}`)
          finish(r)
        },
      },
    )

  return {
    ...cart,
    fresh,
    cartOk,
    needNote,
    /** Why the sale cannot go to payment yet, or null. */
    reason:
      lines.length === 0
        ? "Avval mahsulot qo'shing"
        : !cartOk
          ? "Savatda noto'g'ri soni yoki chegirma bor"
          : needNote
            ? "100% chegirma uchun sababini yozing (Izoh qo'shish)"
            : null,
    /** The estimate from the cart; the server's draft is authoritative. */
    total,
    gross,
    discount: gross - total,
    units: formatQty(sumQtys(validLines.map((l) => l.qty))),
    allValid: validLines.length === lines.length,
    save,
    cancel,
    hold,
    pay,
    deposit,
    holdError,
    setHoldError,
    kept: draft && kept?.draftId === draft.id ? kept.chosen : undefined,
    keep: (chosen: Chosen) => {
      if (draft) setKept({ draftId: draft.id, chosen })
    },
    next,
    abandon,
    toPayment,
    holdCart,
    payDraft,
    takeDeposit,
  }
}
