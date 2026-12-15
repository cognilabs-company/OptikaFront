import { useId, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { errorMessage, httpStatus } from '@/api/errors'
import { draftState, receiptUrl, useCancelDraft, useOrderAction, usePayOrder, useSaveDraft } from '@/api/pos'
import type { Order, PayMethod, Register, Session } from '@/api/types'
import { Alert, Button } from '@/components/ui'
import { lineIsValid, useMaxDiscount } from '@/features/pos/cartRules'
import { DepositForm } from '@/features/pos/DepositForm'
import { cartSignature, useCart } from '@/features/pos/cartStore'
import { fromTiyin, isDecimal, normalizeAmount, toTiyin } from '@/lib/money'
import { formatMoney } from '@/lib/format'

/**
 * Two steps: "To'lovga o'tish" saves the cart as a server draft (server prices and totals are authoritative),
 * then the payment form pays exactly the draft's due amount. Editing the cart afterwards makes the draft stale:
 * the button rewrites it (PATCH) before paying, so stale lines are never paid.
 */
export function Checkout({ register, session }: { register: Register; session: Session }) {
  const { lines, customer, doctorId, diagnosis, examIds, draft, draftOf, done } = useCart(
    useShallow((s) => ({
      lines: s.lines,
      customer: s.customer,
      doctorId: s.doctorId,
      diagnosis: s.diagnosis,
      examIds: s.examIds,
      draft: s.draft,
      draftOf: s.draftOf,
      done: s.done,
    })),
  )
  const setDraft = useCart((s) => s.setDraft)
  const dropDraft = useCart((s) => s.dropDraft)
  const finish = useCart((s) => s.finish)
  const reset = useCart((s) => s.reset)
  const maxDiscount = useMaxDiscount(register)
  const save = useSaveDraft(session.id)
  const cancel = useCancelDraft(session.id)
  const pay = usePayOrder(session.id)
  const deposit = useOrderAction(session.id)
  // a pre-order (deposit now, the rest at pickup) needs a customer and a till that allows it
  const [mode, setMode] = useState<'pay' | 'preorder'>('pay')
  const canPreorder = register.preorder_enabled && customer !== null
  const preorder = mode === 'preorder' && canPreorder

  const next = () => {
    save.reset()
    pay.reset()
    deposit.reset()
    cancel.reset()
    setMode('pay')
    reset()
  }

  /** The customer walked away: empty the cart and cancel the server draft (else it blocks closing the shift). */
  const abandon = () => {
    if (!window.confirm("Sotuv bekor qilinsinmi? Savat tozalanadi.")) return
    if (draft) cancel.mutate(draft.id, { onSuccess: next, onError: (err) => void reconcile(err) })
    else next()
  }
  if (done) return <Done order={done} onNext={next} />

  const signature = cartSignature({ lines, customer, doctorId, diagnosis, examIds })
  const fresh = draft !== null && draftOf === signature
  const cartOk = lines.length > 0 && lines.every((l) => lineIsValid(l, maxDiscount))

  const reconcile = async (err: unknown) => {
    const s = httpStatus(err)
    if (!draft || (s !== 409 && s !== 404)) return
    const real = await draftState(draft.id)
    if (real?.status === 'paid') finish(real)
    else if (real === null || real.status !== 'draft') dropDraft()
  }

  const toPayment = () => {
    pay.reset() // an old payment error belongs to the old draft contents
    save.mutate(
      {
        draftId: draft?.id ?? null,
        input: {
          sessionId: session.id,
          customerId: customer?.id ?? null,
          doctorId,
          diagnosisType: diagnosis,
          examIds,
          lines: lines.map((l) => ({ variant_id: l.key, qty: l.qty, discount_pct: l.discountPct })),
        },
      },
      {
        onSuccess: (order) => setDraft(order, signature),
        // 409/404 on PATCH: the draft is no longer a draft. Paid (e.g. a retried request) = done; else start over.
        onError: (err) => void reconcile(err),
      },
    )
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      {canPreorder && (
        <fieldset className="flex gap-4 text-sm" disabled={pay.isPending || deposit.isPending}>
          <legend className="sr-only">Sotuv turi</legend>
          <label className="flex items-center gap-1.5">
            <input type="radio" name="sale-mode" checked={!preorder} onChange={() => setMode('pay')} /> To'liq to'lov
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" name="sale-mode" checked={preorder} onChange={() => setMode('preorder')} /> Oldindan
            buyurtma (depozit)
          </label>
        </fieldset>
      )}
      {save.error && <Alert>{errorMessage(save.error)}</Alert>}
      {!fresh ? (
        <Button onClick={toPayment} disabled={!cartOk} loading={save.isPending} className="py-3 text-base">
          To'lovga o'tish
        </Button>
      ) : preorder ? (
        <DepositForm
          key={`${draft.id}:${draft.amount_total}`}
          order={draft}
          register={register}
          methods={register.methods.filter((m) => m.is_active)}
          pending={deposit.isPending}
          error={deposit.error ? errorMessage(deposit.error) : null}
          submitLabel="Depozitni olish"
          onSubmit={(v) =>
            deposit.mutate({ order: draft, action: { kind: 'deposit', ...v } }, { onSuccess: finish })
          }
        />
      ) : (
        <PaymentForm
          key={`${draft.id}:${draft.amount_total}`}
          order={draft}
          methods={register.methods.filter((m) => m.is_active)}
          hasCustomer={customer !== null}
          pending={pay.isPending}
          error={pay.error ? errorMessage(pay.error) : null}
          onPay={(payments) => pay.mutate({ orderId: draft.id, payments }, { onSuccess: finish })}
        />
      )}
      {!cartOk && lines.length > 0 && (
        <p className="text-xs text-danger">Savatda noto'g'ri soni yoki chegirma bor</p>
      )}
      {cancel.error && <Alert>{errorMessage(cancel.error)}</Alert>}
      {(lines.length > 0 || draft) && (
        <Button
          variant="ghost"
          onClick={abandon}
          loading={cancel.isPending}
          disabled={pay.isPending || save.isPending || deposit.isPending}
        >
          Sotuvni bekor qilish
        </Button>
      )}
    </div>
  )
}

const METHOD_ORDER: Record<PayMethod['type'], number> = { cash: 0, card: 1, other: 2, credit: 3 }

export function PaymentForm({
  order,
  methods,
  hasCustomer,
  pending,
  error,
  onPay,
}: {
  order: Order
  methods: PayMethod[]
  hasCustomer: boolean
  pending: boolean
  error: string | null
  onPay: (payments: { method_id: string; amount: string }[]) => void
}) {
  const problemId = useId()
  const sorted = [...methods].sort((a, b) => METHOD_ORDER[a.type] - METHOD_ORDER[b.type])
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  // to collect now: total minus deposits already taken (due_amount is the credit balance AFTER paying, not this)
  const due = toTiyin(order.amount_total) - toTiyin(order.deposit_total)

  const parsed = sorted.map((m) => {
    const raw = normalizeAmount(amounts[m.id] ?? '')
    const ok = raw === '' || (isDecimal(raw) && toTiyin(raw) >= 0n)
    return { m, raw, ok, value: ok && raw !== '' ? toTiyin(raw) : 0n }
  })
  const paid = parsed.reduce((s, p) => s + p.value, 0n)
  const cashPaid = parsed.filter((p) => p.m.type === 'cash').reduce((s, p) => s + p.value, 0n)
  const remaining = due - paid
  const change = paid > due ? paid - due : 0n
  const creditUsed = parsed.some((p) => p.m.type === 'credit' && p.value > 0n)

  let problem: string | null = null
  if (parsed.some((p) => !p.ok)) problem = "Summa noto'g'ri kiritilgan"
  else if (remaining > 0n) problem = `Yana ${formatMoney(remaining)} to'lanishi kerak`
  else if (change > cashPaid) problem = "Ortiqcha to'lov faqat naqd puldan qaytim bo'lishi mumkin"
  else if (creditUsed && !hasCustomer) problem = 'Nasiya uchun mijoz tanlang'

  const fillRest = (methodId: string) => {
    const others = parsed.filter((p) => p.m.id !== methodId).reduce((s, p) => s + p.value, 0n)
    const rest = due - others
    setAmounts((a) => ({ ...a, [methodId]: rest > 0n ? fromTiyin(rest) : '' }))
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (problem) return
    onPay(parsed.filter((p) => p.value > 0n).map((p) => ({ method_id: p.m.id, amount: fromTiyin(p.value) })))
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3">
      {/* the one big number on the screen: what the customer pays now */}
      <div className="flex flex-col gap-1">
        <span className="text-sm text-muted">To'lanadi ({order.number})</span>
        <output className="text-display font-bold tracking-tight text-ink tabular-nums" aria-live="polite">
          {formatMoney(due)}
        </output>
      </div>
      {toTiyin(order.discount_total) > 0n && (
        <div className="text-xs text-muted">Chegirma: {formatMoney(order.discount_total)}</div>
      )}
      {parsed.map(({ m, ok }) => (
        <div key={m.id} className="flex items-end gap-2">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="text-ink">{m.name}</span>
            <input
              value={amounts[m.id] ?? ''}
              onChange={(e) => setAmounts((a) => ({ ...a, [m.id]: e.target.value }))}
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!ok || undefined}
              className="rounded-md border border-field px-3 py-2 aria-invalid:border-danger"
            />
          </label>
          <Button variant="secondary" onClick={() => fillRest(m.id)} aria-label={`${m.name}: qolgan summa`}>
            Qolgani
          </Button>
        </div>
      ))}
      {change > 0n && cashPaid >= change && (
        <div className="flex justify-between rounded bg-ok-soft px-3 py-2 text-sm font-semibold text-ok tabular-nums" aria-live="polite">
          <span>Qaytim</span>
          <span>{formatMoney(change)}</span>
        </div>
      )}
      <p id={problemId} className="text-sm text-muted" aria-live="polite">
        {problem}
      </p>
      {error && <Alert>{error}</Alert>}
      <Button
        type="submit"
        disabled={problem !== null}
        loading={pending}
        aria-describedby={problem ? problemId : undefined}
        className="py-3 text-base"
      >
        To'lash
      </Button>
    </form>
  )
}

function Done({ order, onNext }: { order: Order; onNext: () => void }) {
  const pre = order.status === 'preorder_open' || order.status === 'preorder_ready'
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-ok bg-ok-soft p-4 tabular-nums" role="status">
      <div className="text-lg font-semibold text-ok">
        {pre ? `Oldindan buyurtma qabul qilindi: ${order.number}` : `To'landi: ${order.number}`}
      </div>
      <div className="flex justify-between text-sm">
        <span>Jami</span>
        <span>{formatMoney(order.amount_total)}</span>
      </div>
      {pre && (
        <>
          <div className="flex justify-between text-sm">
            <span>Depozit</span>
            <span>{formatMoney(order.deposit_total)}</span>
          </div>
          <div className="flex justify-between text-sm font-semibold">
            <span>Olib ketishda to'lanadi</span>
            <span>{formatMoney(toTiyin(order.amount_total) - toTiyin(order.deposit_total))}</span>
          </div>
        </>
      )}
      {toTiyin(order.due_amount) > 0n && (
        <div className="flex justify-between text-sm">
          <span>Nasiya</span>
          <span>{formatMoney(order.due_amount)}</span>
        </div>
      )}
      {order.change && toTiyin(order.change) > 0n && (
        <div className="flex justify-between text-base font-semibold">
          <span>Qaytim</span>
          <span>{formatMoney(order.change)}</span>
        </div>
      )}
      <a
        href={receiptUrl(order.id)}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-md border border-coat px-4 py-2 text-center text-sm font-medium text-coat-strong hover:bg-surface"
      >
        Chekni chop etish
      </a>
      <Button onClick={onNext} autoFocus>
        Yangi sotuv
      </Button>
    </div>
  )
}
