import { useShallow } from 'zustand/react/shallow'

import { useMe } from '@/api/auth'
import { useCustomerExams } from '@/api/pos'
import type { Exam } from '@/api/types'
import { useCart } from '@/features/pos/cartStore'
import { formatDateTime, formatDiopter } from '@/lib/format'
import { hasPerm } from '@/lib/permissions'

/** Can this exam be linked to the order: confirmed, and not taken by another order (the server refuses the rest). */
export const isFree = (e: Exam, orderId: string | null) =>
  e.status === 'confirmed' && (e.order_id === null || e.order_id === orderId)

const isZero = (v: string | null | undefined) => v === null || v === undefined || Number(v) === 0

/** The powers on one line, enough to pick a lens by: "OD -2,00/-0,50 · OS -1,75". */
export function rxText(e: Exam): string {
  return e.eyes
    .filter((x) => x.sph != null || !isZero(x.cyl))
    .map((x) => `${x.eye} ${formatDiopter(x.sph)}${isZero(x.cyl) ? '' : `/${formatDiopter(x.cyl)}`}`)
    .join(' · ')
}

/** "22 Dekabr 2026" in Tashkent time */
export const examDay = (e: Exam) => formatDateTime(e.exam_at).split(',')[0] ?? ''

/**
 * The prescriptions of the customer in the cart. Most sales have none (no customer, or no exam), so every
 * caller must look right with an empty answer: `free` can be linked, `other` can only be looked at.
 */
export function usePrescriptions() {
  const { customerId, examIds, draftId } = useCart(
    useShallow((s) => ({ customerId: s.customer?.id ?? null, examIds: s.examIds, draftId: s.draft?.id ?? null })),
  )
  const allowed = hasPerm(useMe().data, 'exam.read')
  const exams = useCustomerExams(allowed ? customerId : null)
  const all = customerId ? (exams.data ?? []) : []
  const chosen = all.filter((e) => examIds.includes(e.id))
  // a linked one stays on top wherever it is in the list, so that it can always be taken off
  const free = all.filter((e) => isFree(e, draftId) || examIds.includes(e.id))
  return {
    allowed,
    customerId,
    free,
    other: all.filter((e) => !free.includes(e)),
    chosen,
    /** worth telling the cashier about: there is one to link and none is linked yet */
    offer: chosen.length === 0 ? (free[0] ?? null) : null,
    loading: allowed && customerId !== null && exams.isPending,
    error: exams.isError ? exams.error : null,
  }
}
