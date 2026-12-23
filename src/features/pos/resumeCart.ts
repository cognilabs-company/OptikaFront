import { useState } from 'react'

import { api } from '@/api/client'
import { errorMessage, httpStatus } from '@/api/errors'
import { useResumeOrder } from '@/api/pos'
import type { Customer, Order, Register, Session, Variant } from '@/api/types'
import { cartSignature, type CartLine, useCart } from '@/features/pos/cartStore'
import { confirmAction } from '@/lib/confirm'
import { fromTiyin, lineTotal, normalizeAmount, sumQtys, toInputDecimal, toTiyin } from '@/lib/money'
import { toast } from '@/lib/toast'

/** Fetches a single variant with branch pricing & image (404 returns null so resume still succeeds). */
async function fetchVariant(variantId: string, branchId: string): Promise<Variant | null> {
  try {
    return (await api.get<Variant>(`/catalog/variants/${variantId}`, { params: { branch_id: branchId } })).data
  } catch (err) {
    if (httpStatus(err) === 404) return null
    throw err
  }
}

/**
 * Rebuilds cart lines and metadata from a resumed server order (merging duplicate variant rows and preserving exact
 * tiyin discounts via `discountBy: 'final'`).
 */
async function buildResumedCart(order: Order, branchId: string) {
  const uniqueVids = [...new Set(order.lines.map((l) => l.variant_id))]
  const [variantsList, customer] = await Promise.all([
    Promise.all(uniqueVids.map((vid) => fetchVariant(vid, branchId))),
    order.customer_id
      ? api
          .get<Customer>(`/customers/${order.customer_id}`)
          .then((r) => r.data)
          .catch(() => null)
      : Promise.resolve(null),
  ])
  const variantsById = new Map<string, Variant>()
  for (const v of variantsList) if (v) variantsById.set(v.id, v)

  const qtyByVid = new Map<string, string[]>()
  const subtotalByVid = new Map<string, bigint>()
  const firstLineByVid = new Map<string, Order['lines'][number]>()
  for (const l of order.lines) {
    if (!firstLineByVid.has(l.variant_id)) firstLineByVid.set(l.variant_id, l)
    const qtys = qtyByVid.get(l.variant_id) ?? []
    qtys.push(normalizeAmount(toInputDecimal(l.qty, '1')))
    qtyByVid.set(l.variant_id, qtys)
    subtotalByVid.set(l.variant_id, (subtotalByVid.get(l.variant_id) ?? 0n) + toTiyin(l.subtotal))
  }

  const lines: CartLine[] = []
  for (const [vid, line] of firstLineByVid.entries()) {
    const v = variantsById.get(vid)
    const price = normalizeAmount(toInputDecimal(v?.price ?? line.list_price, '0'))
    const qty = sumQtys(qtyByVid.get(vid) ?? ['1'])
    const subtotalTiyin = subtotalByVid.get(vid) ?? 0n
    let grossTiyin: bigint
    try {
      grossTiyin = lineTotal(price, qty, '0')
    } catch {
      grossTiyin = subtotalTiyin
    }
    const discounted = subtotalTiyin < grossTiyin
    lines.push({
      key: vid,
      variant: {
        id: vid,
        name: v?.name ?? line.variant_name ?? 'Mahsulot',
        combination: v?.combination ?? '',
        barcode: v?.barcode ?? null,
        price,
        uom: v?.uom ?? null,
        thumb_url: v?.thumb_url ?? null,
      },
      qty,
      discountBy: discounted ? 'final' : 'pct',
      discount: discounted ? fromTiyin(subtotalTiyin) : '0',
    })
  }

  const meta = {
    customer,
    sellerId: order.seller_id,
    doctorId: order.doctor_id,
    masterId: order.master_id,
    diagnosis: order.diagnosis_type,
    examIds: (order.exams ?? []).map((e) => e.id),
    note: order.note ?? '',
    expectedDate: order.expected_date ?? '',
  }
  const customerMissing = Boolean(order.customer_id && !customer)
  return { lines, meta, signature: cartSignature({ lines, ...meta }), customerMissing }
}

/** Takes a held cart back onto the Sale tab (asks first when the current cart would be lost). */
export function useResumeCart(register: Register, session: Session, onResumed: () => void) {
  const resume = useResumeOrder(session.id)
  const restoreCart = useCart((s) => s.restoreCart)
  const [resumingId, setResumingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const resumeCart = async (order: Order) => {
    setError(null)
    if (useCart.getState().lines.length > 0) {
      const ok = await confirmAction({
        title: 'Joriy savat almashtirilsinmi?',
        message: "Joriy savatda to'lanmagan mahsulotlar bor. Davom etsangiz ular o'rniga kutishdagi savat ochiladi.",
        confirmLabel: 'Almashtirish',
        tone: 'danger',
      })
      if (!ok) return
    }
    setResumingId(order.id)
    try {
      const resumed = await resume.mutateAsync(order.id)
      const built = await buildResumedCart(resumed, register.branch_id)
      restoreCart(built.lines, built.meta, resumed, built.signature)
      if (built.customerMissing) {
        toast.warning("Mijozni yuklab bo'lmadi — qayta tanlang")
      } else {
        toast.success(`Savat davom ettirildi: ${resumed.number}`)
      }
      onResumed()
    } catch (err) {
      setError(httpStatus(err) === 409 ? "Bu savatni boshqa kassir olib bo'lgan." : errorMessage(err))
    } finally {
      setResumingId(null)
    }
  }
  return { resumeCart, resumingId, error, setError }
}
