import { useEffect, useId, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { useMe } from '@/api/auth'
import { errorMessage, httpStatus } from '@/api/errors'
import { draftState, useCancelDraft, useHoldOrder, useOrderAction, usePayOrder, useSaveDraft } from '@/api/pos'
import type { Order, PayMethod, Register, Session } from '@/api/types'
import { AmountInput } from '@/components/AmountInput'
import { IconCheck, IconClock, IconClose, IconPlus, IconWallet } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Alert, Button, Card, FIELD, TextAreaField } from '@/components/ui'
import { lineIsValid, useCanDiscount } from '@/features/pos/cartRules'
import { BlockedReceiptLink } from '@/features/pos/BlockedReceiptLink'
import { DepositForm } from '@/features/pos/DepositForm'
import { HoldLabelModal } from '@/features/pos/HeldCarts'
import { Segmented } from '@/components/Segmented'
import { outOfReach, useMoneyHotkeys } from '@/features/pos/moneyHotkeys'
import { ReceiptButton } from '@/features/pos/ReceiptButton'
import { cartSignature, useCart } from '@/features/pos/cartStore'
import { confirmAction } from '@/lib/confirm'
import { lineDiscount, lineDiscountField, lineGross, spreadDiscount, SUM } from '@/features/pos/discount'
import { fromTiyin, isDecimal, normalizeAmount, sumQtys, toInputDecimal, toTiyin } from '@/lib/money'
import { formatMoney, formatPercent, formatQty } from '@/lib/format'
import { useReceiptPrinter } from '@/lib/receiptPrinter'
import { toast } from '@/lib/toast'
import { useUi } from '@/stores/ui'

/**
 * Two steps: "To'lovga o'tish" saves the cart as a server draft (server prices and totals are authoritative),
 * then the payment form pays exactly the draft's due amount. Editing the cart afterwards makes the draft stale:
 * the button rewrites it (PATCH) before paying, so stale lines are never paid.
 */
export function Checkout({ register, session }: { register: Register; session: Session }) {
  const me = useMe()
  const { lines, customer, sellerId, doctorId, masterId, diagnosis, examIds, note, expectedDate, draft, draftOf, done } = useCart(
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
  const setNote = useCart((s) => s.setNote)
  const setDraft = useCart((s) => s.setDraft)
  const dropDraft = useCart((s) => s.dropDraft)
  const finish = useCart((s) => s.finish)
  const reset = useCart((s) => s.reset)
  const canDiscount = useCanDiscount(register)
  const save = useSaveDraft(session.id)
  const cancel = useCancelDraft(session.id)
  const hold = useHoldOrder(session.id)
  const pay = usePayOrder(session.id)
  const deposit = useOrderAction(session.id)
  // a pre-order (deposit now, the rest at pickup) needs a customer and a till that allows it
  const [mode, setMode] = useState<'pay' | 'preorder'>('pay')
  const [noteOpen, setNoteOpen] = useState(false)
  const [holdOpen, setHoldOpen] = useState(false)
  const [holdError, setHoldError] = useState<string | null>(null)
  // how this draft was being paid: a cart edited after "To'lovga o'tish" must not lose the chosen method
  const [kept, setKept] = useState<{ draftId: string; chosen: Chosen } | null>(null)
  const posMode = useUi((s) => s.posMode)
  const canPreorder = register.preorder_enabled && customer !== null
  const preorder = mode === 'preorder' && canPreorder

  const next = () => {
    save.reset()
    pay.reset()
    deposit.reset()
    cancel.reset()
    hold.reset()
    setHoldError(null)
    setHoldOpen(false)
    setMode('pay')
    setKept(null)
    reset()
  }

  /** The customer walked away: empty the cart and cancel the server draft (else it blocks closing the shift). */
  const abandon = async () => {
    const ok = await confirmAction({
      title: 'Sotuv bekor qilinsinmi?',
      message: 'Savat tozalanadi.',
      confirmLabel: 'Ha, bekor qilish',
      tone: 'danger',
    })
    if (!ok) return
    if (draft) cancel.mutate(draft.id, { onSuccess: next, onError: (err) => void reconcile(err) })
    else next()
  }
  const effectiveSellerId = sellerId ?? me.data?.employee_id ?? null
  const signature = cartSignature({ lines, customer, sellerId, doctorId, masterId, diagnosis, examIds, note, expectedDate })
  const fresh = draft !== null && draftOf === signature
  const cartOk = lines.length > 0 && lines.every(lineIsValid)
  const validLines = lines.filter(lineIsValid)
  const total = validLines.reduce((sum, l) => sum + (lineDiscount(l)?.net ?? 0n), 0n)
  const gross = validLines.reduce((sum, l) => sum + lineGross(l), 0n)
  const discount = gross - total
  const needNote = cartOk && gross > 0n && total === 0n && !note.trim()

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
          sellerId: effectiveSellerId,
          doctorId,
          masterId,
          diagnosisType: diagnosis,
          examIds,
          note: note.trim() || null,
          expectedDate: expectedDate || null,
          lines: lines.map((l) => ({ variant_id: l.key, qty: l.qty, ...lineDiscountField(l) })),
        },
      },
      {
        onSuccess: (order) => setDraft(order, signature),
        // 409/404 on PATCH: the draft is no longer a draft. Paid (e.g. a retried request) = done; else start over.
        onError: (err) => void reconcile(err),
      },
    )
  }

  const onHoldSubmit = async (label: string) => {
    setHoldError(null)
    try {
      let orderId = draft?.id
      if (!fresh || !orderId) {
        const saved = await save.mutateAsync({
          draftId: draft?.id ?? null,
          input: {
            sessionId: session.id,
            customerId: customer?.id ?? null,
            sellerId: effectiveSellerId,
            doctorId,
            masterId,
            diagnosisType: diagnosis,
            examIds,
            note: note.trim() || null,
            expectedDate: expectedDate || null,
            lines: lines.map((l) => ({ variant_id: l.key, qty: l.qty, ...lineDiscountField(l) })),
          },
        })
        setDraft(saved, signature)
        orderId = saved.id
      }
      await hold.mutateAsync({ orderId, label })
      toast.success("Savat kutishga qo'yildi")
      next()
    } catch (err) {
      await reconcile(err)
      setHoldError(errorMessage(err))
    }
  }

  // F9 shortcut: go straight to payment without moving hand off keyboard/scanner
  useEffect(() => {
    if (done || fresh || !cartOk || needNote || save.isPending) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F9' || outOfReach(document.getElementById('pos-panel-sale'))) return
      e.preventDefault()
      toPayment()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (done) return <Done order={done} onNext={next} />

  // what the cashier sees before paying: the server's draft is authoritative, this is the estimate from the cart
  const totalText = formatMoney(total)
  const totalSize =
    totalText.length >= 18
      ? 'text-xl sm:text-[1.375rem]'
      : totalText.length >= 14
        ? 'text-2xl sm:text-[1.625rem]'
        : 'text-2xl sm:text-[2.125rem]'
  const units = formatQty(sumQtys(validLines.map((l) => l.qty)))
  const reason =
    lines.length === 0
      ? "Avval mahsulot qo'shing"
      : !cartOk
        ? "Savatda noto'g'ri soni yoki chegirma bor"
        : needNote
          ? "100% chegirma uchun sababini yozing (Izoh qo'shish)"
          : null

  return (
    <Card className="flex flex-col gap-2 p-2.5">
      {canPreorder && (
        <Segmented
          legend="Sotuv turi"
          name="sale-mode"
          size="sm"
          fullWidth
          value={preorder ? 'preorder' : 'pay'}
          onChange={setMode}
          disabled={pay.isPending || deposit.isPending}
          options={[
            { id: 'pay', label: "To'liq to'lov" },
            { id: 'preorder', label: 'Oldindan buyurtma (depozit)' },
          ]}
        />
      )}
      {save.error && <Alert>{errorMessage(save.error)}</Alert>}
      {!fresh ? (
        <>
          <div className="flex items-center justify-between gap-2 rounded-md bg-paper px-2.5 py-1.5">
            <span className="flex min-w-0 flex-col">
              <span className="text-xs font-medium text-muted">Jami (taxminiy)</span>
              {lines.length > 0 && (
                <span className="text-xs text-muted tabular-nums">
                  {units} dona
                  {discount > 0n && <span className="text-ok"> · -{formatMoney(discount)}</span>}
                </span>
              )}
            </span>
            <output
              className={`${totalSize} shrink-0 leading-none font-bold tracking-tight whitespace-nowrap tabular-nums ${lines.length === 0 ? 'text-field' : 'text-ink'}`}
              aria-live="polite"
            >
              {totalText}
            </output>
          </div>
          {canDiscount && lines.length > 0 && (
            <ReceiptDiscount
              gross={gross}
              discount={discount}
              validCart={validLines.length === lines.length}
            />
          )}
          <button
            type="button"
            onClick={() => setNoteOpen(true)}
            className="flex min-h-9 w-full touch-manipulation items-center justify-center gap-1.5 rounded-md border border-line bg-paper px-2.5 py-1 text-sm font-medium text-ink transition-colors hover:border-field hover:bg-line-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
          >
            {note.trim() ? (
              <span className="truncate text-coat-strong">Izoh: {note.trim()}</span>
            ) : (
              <>
                <IconPlus size={16} className="text-muted" />
                <span>Izoh qo'shish</span>
              </>
            )}
          </button>
          <Modal
            open={noteOpen}
            onClose={() => setNoteOpen(false)}
            title="Sotuvga izoh"
            size="sm"
            footer={
              <>
                <Button
                  variant="ghost"
                  disabled={!note.trim()}
                  onClick={() => {
                    setNote('')
                    setNoteOpen(false)
                  }}
                  className="mr-auto text-danger hover:bg-danger-soft disabled:text-muted"
                >
                  Olib tashlash
                </Button>
                <Button size="lg" onClick={() => setNoteOpen(false)}>
                  Tayyor
                </Button>
              </>
            }
          >
            <TextAreaField
              label="Izoh"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Masalan: tekinga berildi, chegirma sababi..."
              rows={4}
            />
          </Modal>
          <div className="flex flex-col gap-1.5">
            <Button
              size="lg"
              onClick={toPayment}
              disabled={!cartOk || needNote}
              loading={save.isPending}
              icon={<IconWallet size={19} />}
              className={`w-full touch-manipulation text-base ${posMode ? 'h-12 font-semibold active:scale-[0.98] xl:h-14 xl:text-lg' : ''}`}
            >
              To'lovga o'tish
              <kbd className="ml-1 hidden rounded-sm border border-on-coat/35 bg-on-coat/15 px-1.5 py-0.5 text-xs leading-none font-medium sm:inline">
                F9
              </kbd>
            </Button>
            {reason && (
              <p className={`text-center text-xs ${lines.length > 0 ? 'text-danger' : 'text-muted'}`}>{reason}</p>
            )}
          </div>
        </>
      ) : preorder ? (
        <DepositForm
          key={`${draft.id}:${draft.amount_total}`}
          order={draft}
          methods={register.methods.filter((m) => m.is_active)}
          pending={deposit.isPending}
          error={deposit.error ? errorMessage(deposit.error) : null}
          submitLabel="Depozitni olish"
          onSubmit={(v) =>
            deposit.mutate(
              { order: draft, action: { kind: 'deposit', ...v } },
              {
                onSuccess: (r) => {
                  toast.success(`Depozit qabul qilindi: ${r.number}`)
                  finish(r)
                },
              },
            )
          }
        />
      ) : (
        <PaymentForm
          key={`${draft.id}:${draft.amount_total}`}
          order={draft}
          methods={register.methods.filter((m) => m.is_active)}
          hasCustomer={customer !== null}
          initial={kept?.draftId === draft.id ? kept.chosen : undefined}
          onChosen={(chosen) => setKept({ draftId: draft.id, chosen })}
          pending={pay.isPending}
          error={pay.error ? errorMessage(pay.error) : null}
          onPay={(payments) =>
            pay.mutate(
              { orderId: draft.id, payments },
              {
                onSuccess: (r) => {
                  toast.success(`To'lov qabul qilindi: ${r.number}`)
                  finish(r)
                },
              },
            )
          }
        />
      )}
      {fresh && !cartOk && lines.length > 0 && (
        <p className="text-xs text-danger">Savatda noto'g'ri soni yoki chegirma bor</p>
      )}
      {cancel.error && <Alert>{errorMessage(cancel.error)}</Alert>}
      {(lines.length > 0 || draft) && (
        <div className="flex flex-col gap-2">
          {lines.length > 0 && (
            <Button
              variant="secondary"
              icon={<IconClock size={16} />}
              disabled={!cartOk || needNote || pay.isPending || deposit.isPending || cancel.isPending || hold.isPending}
              loading={hold.isPending}
              onClick={() => {
                setHoldError(null)
                setHoldOpen(true)
              }}
              className="w-full"
            >
              Kutishga qo'yish
            </Button>
          )}
          <Button
            variant="danger"
            size="sm"
            onClick={() => void abandon()}
            loading={cancel.isPending}
            disabled={pay.isPending || save.isPending || deposit.isPending || hold.isPending}
          >
            Sotuvni bekor qilish
          </Button>
        </div>
      )}
      {holdOpen && (
        <HoldLabelModal
          open
          loading={save.isPending || hold.isPending}
          error={holdError}
          onClose={() => {
            if (!save.isPending && !hold.isPending) setHoldOpen(false)
          }}
          onConfirm={(label) => void onHoldSubmit(label)}
        />
      )}
    </Card>
  )
}

const METHOD_ORDER: Record<PayMethod['type'], number> = { cash: 0, card: 1, other: 2, credit: 3 }

/** The picked methods, in the order they were picked, and the sums typed for them. */
interface Chosen {
  ids: string[]
  amounts: Record<string, string>
}
const NOTHING: Chosen = { ids: [], amounts: {} }

/** The same methods for a new total: the earlier ones keep their sums, the last one picked takes the rest. */
function carryOver(chosen: Chosen, usable: PayMethod[], due: bigint): Chosen {
  const ids = chosen.ids.filter((id) => usable.some((m) => m.id === id))
  const next: Chosen = { ids: [], amounts: {} }
  let rest = due
  ids.forEach((id, i) => {
    const raw = normalizeAmount(chosen.amounts[id] ?? '')
    const typed = isDecimal(raw) ? toTiyin(raw) : 0n
    const part = i === ids.length - 1 || typed > rest ? rest : typed
    if (part <= 0n) return
    next.ids.push(id)
    next.amounts[id] = toInputDecimal(fromTiyin(part))
    rest -= part
  })
  return next
}

export function PaymentForm({
  order,
  methods,
  hasCustomer,
  initial,
  onChosen,
  pending,
  error,
  onPay,
}: {
  order: Order
  methods: PayMethod[]
  hasCustomer: boolean
  /** What was picked before the order's total changed. */
  initial?: Chosen
  onChosen?: (chosen: Chosen) => void
  pending: boolean
  error: string | null
  onPay: (payments: { method_id: string; amount: string }[]) => void
}) {
  const problemId = useId()
  const form = useRef<HTMLFormElement>(null)
  const posMode = useUi((s) => s.posMode)
  const sorted = [...methods].sort((a, b) => METHOD_ORDER[a.type] - METHOD_ORDER[b.type])
  // to collect now: total minus deposits already taken (due_amount is the credit balance AFTER paying, not this)
  const due = toTiyin(order.amount_total) - toTiyin(order.deposit_total)
  const [chosen, setChosen] = useState<Chosen>(() =>
    initial
      ? carryOver(
          initial,
          methods.filter((m) => m.type !== 'credit' || hasCustomer),
          due,
        )
      : NOTHING,
  )
  const { ids: selectedIds, amounts } = chosen
  const choose = (next: Chosen) => {
    setChosen(next)
    onChosen?.(next)
  }
  const setAmount = (methodId: string, amount: string) =>
    choose({ ids: selectedIds, amounts: { ...amounts, [methodId]: amount } })

  const parsed = sorted.map((m) => {
    const active = selectedIds.includes(m.id)
    const raw = active ? normalizeAmount(amounts[m.id] ?? '') : ''
    const ok = raw === '' || (isDecimal(raw) && toTiyin(raw) >= 0n)
    return { m, active, raw, ok, value: ok && raw !== '' ? toTiyin(raw) : 0n }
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

  const addOrFillMethod = (m: PayMethod) => {
    const alreadyActive = selectedIds.includes(m.id)
    const hasValue = (amounts[m.id] ?? '').trim() !== ''
    if (alreadyActive && hasValue) {
      // Never overwrite an amount the cashier already typed when pressing F1–F4 / button again.
      document.getElementById(`${problemId}-${m.id}`)?.focus()
      return
    }
    const others = parsed.filter((p) => p.m.id !== m.id).reduce((s, p) => s + p.value, 0n)
    const rest = due - others
    choose({
      ids: alreadyActive ? selectedIds : [...selectedIds, m.id],
      amounts: rest > 0n ? { ...amounts, [m.id]: toInputDecimal(fromTiyin(rest)) } : amounts,
    })
  }

  const removeMethod = (methodId: string) => {
    const left = { ...amounts }
    delete left[methodId]
    choose({ ids: selectedIds.filter((id) => id !== methodId), amounts: left })
  }

  const fillRest = (methodId: string) => {
    const others = parsed.filter((p) => p.m.id !== methodId).reduce((s, p) => s + p.value, 0n)
    const rest = due - others
    setAmount(methodId, rest > 0n ? toInputDecimal(fromTiyin(rest)) : '')
  }

  const addCashPreset = (methodId: string, addTiyin: bigint) => {
    const cur = parsed.find((p) => p.m.id === methodId)?.value ?? 0n
    setAmount(methodId, toInputDecimal(fromTiyin(cur + addTiyin)))
  }

  // F1–F4 shortcuts (Billz style) for instant single-tap / hotkey payment selection; F10 submits payment
  useMoneyHotkeys(form, (i) => {
    const m = sorted[i]
    if (m && (m.type !== 'credit' || hasCustomer)) addOrFillMethod(m)
  })

  const activeRows = parsed.filter((p) => p.active)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (problem || pending) return
    onPay(parsed.filter((p) => p.value > 0n).map((p) => ({ method_id: p.m.id, amount: fromTiyin(p.value) })))
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="flex flex-col gap-2.5">
      {/* Header: Total vs Remaining (stacked rows prevent overlap on narrow POS monoblocks) */}
      <div className="flex flex-col gap-1 rounded-lg border border-line-soft bg-paper px-3 py-2 tabular-nums">
        <div className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 truncate text-xs text-muted">
            {toTiyin(order.deposit_total) > 0n ? "To'lanadi" : 'Jami'} ({order.number})
          </span>
          <output className="shrink-0 text-base font-bold leading-tight whitespace-nowrap text-ink sm:text-lg" aria-live="polite">
            {formatMoney(due)}
          </output>
        </div>
        <div className="flex items-baseline justify-between gap-2 border-t border-line-soft pt-1">
          <span className="text-xs text-muted">Qoldi</span>
          <output
            className={`shrink-0 text-base font-bold leading-tight whitespace-nowrap sm:text-lg ${remaining <= 0n ? 'text-ok' : 'text-danger'}`}
            aria-live="polite"
          >
            {remaining <= 0n ? formatMoney(0n) : formatMoney(remaining)}
          </output>
        </div>
      </div>
      {toTiyin(order.discount_total) > 0n && (
        <div className="-mt-1 text-xs text-muted tabular-nums">Chegirma: {formatMoney(order.discount_total)}</div>
      )}

      {/* Big touch-friendly payment method picker (Billz F1–F4 cards) */}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="To'lov usullari">
        {sorted.map((m, idx) => {
          const isSelected = selectedIds.includes(m.id)
          const disabledCredit = m.type === 'credit' && !hasCustomer
          return (
            <button
              key={m.id}
              type="button"
              data-autofocus={idx === 0 || undefined} // in a dialog the keyboard starts here
              aria-pressed={isSelected}
              disabled={disabledCredit}
              title={disabledCredit ? 'Nasiya uchun mijoz tanlang' : m.name}
              onClick={() => addOrFillMethod(m)}
              className={`flex min-h-11 touch-manipulation items-center justify-between gap-1.5 rounded-md border px-2.5 py-1.5 text-left text-sm font-medium transition-[transform,background-color,border-color,color] select-none active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat disabled:cursor-not-allowed disabled:opacity-50 ${
                isSelected
                  ? 'border-coat bg-coat-soft text-coat-strong'
                  : 'border-line bg-surface text-ink hover:border-field hover:bg-paper'
              }`}
            >
              <span className="flex min-w-0 flex-col">
                <span className="flex min-w-0 items-center gap-1">
                  <span className="truncate">{m.name}</span>
                  {idx < 4 && (
                    <kbd className="hidden rounded-sm border border-line bg-paper px-1 py-0.5 text-xs leading-none font-medium text-muted xl:inline">
                      F{idx + 1}
                    </kbd>
                  )}
                </span>
                {disabledCredit && <span className="text-xs font-normal text-muted">Mijoz kerak</span>}
              </span>
              {isSelected && <IconCheck size={14} className="shrink-0 text-coat" />}
            </button>
          )
        })}
      </div>

      {/* Selected payment method cards: crisp single-row layout with one-tap remove × */}
      {activeRows.length === 0 ? (
        <p className="rounded-md border border-dashed border-line py-2.5 text-center text-xs text-muted">
          To'lov usulini tanlang (F1–F4 yoki bosing)
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {activeRows.map(({ m, ok }) => {
            const inputId = `${problemId}-${m.id}`
            return (
              <div
                key={m.id}
                className="flex flex-col gap-1.5 rounded-md border border-coat-tint bg-surface px-2.5 py-2 shadow-card"
              >
                <div className="flex items-center gap-2">
                  <label htmlFor={inputId} className="min-w-0 max-w-28 shrink-0 truncate text-sm font-semibold text-ink">
                    {m.name}
                  </label>
                  <AmountInput
                    decimals={2}
                    id={inputId}
                    value={amounts[m.id] ?? ''}
                    onChange={(e) => setAmount(m.id, e.target.value)}
                    aria-invalid={!ok || undefined}
                    onFocus={(e) => e.target.select()}
                    className={`${FIELD} h-10 min-w-0 flex-1 text-right text-base font-semibold tabular-nums`}
                  />
                  {remaining > 0n && (
                    <button
                      type="button"
                      onClick={() => fillRest(m.id)}
                      className="shrink-0 rounded-sm bg-coat-soft px-2 py-1 text-xs font-medium text-coat-strong hover:bg-coat-tint"
                    >
                      Qolgani
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`${m.name}: olib tashlash`}
                    onClick={() => removeMethod(m.id)}
                    className="flex size-8 shrink-0 items-center justify-center rounded-sm text-muted hover:bg-danger-soft hover:text-danger"
                  >
                    <IconClose size={15} />
                  </button>
                </div>
                {posMode && m.type === 'cash' && (
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => fillRest(m.id)}
                      className="h-10 flex-1 touch-manipulation rounded-sm border border-line bg-paper px-2 text-xs font-semibold text-ink transition-colors hover:border-coat hover:bg-coat-soft hover:text-coat-strong active:scale-95"
                    >
                      Aniq
                    </button>
                    {(
                      [
                        ['+50k', 5_000_000n],
                        ['+100k', 10_000_000n],
                        ['+200k', 20_000_000n],
                        ['+500k', 50_000_000n],
                      ] as const
                    ).map(([label, add]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => addCashPreset(m.id, add)}
                        className="h-10 flex-1 touch-manipulation rounded-sm border border-line bg-paper px-1.5 text-xs font-semibold text-ink tabular-nums transition-colors hover:border-coat hover:bg-coat-soft hover:text-coat-strong active:scale-95"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {change > 0n && cashPaid >= change && (
        <div
          className="flex items-baseline justify-between gap-3 rounded-md border border-ok/30 bg-ok-soft px-3 py-2 font-semibold text-ok tabular-nums"
          aria-live="polite"
        >
          <span className="text-base">Qaytim</span>
          <span className="text-2xl">{formatMoney(change)}</span>
        </div>
      )}
      <div className="sticky bottom-0 z-10 flex flex-col gap-2 border-t border-line-soft bg-surface/95 pt-2.5 pb-1 backdrop-blur-sm">
        {problem && (
          <p id={problemId} className="text-xs text-muted" aria-live="polite">
            {problem}
          </p>
        )}
        {error && <Alert>{error}</Alert>}
        <Button
          type="submit"
          size="lg"
          disabled={problem !== null}
          loading={pending}
          aria-describedby={problem ? problemId : undefined}
          className="h-13 w-full touch-manipulation text-lg font-semibold active:scale-[0.98]"
        >
          To'lash
          <kbd className="ml-1 hidden rounded-sm border border-on-coat/35 bg-on-coat/15 px-1.5 py-0.5 text-[11px] font-medium sm:inline">
            F10
          </kbd>
        </Button>
      </div>
    </form>
  )
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 text-sm ${strong ? 'font-semibold' : ''}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}

function Done({ order, onNext }: { order: Order; onNext: () => void }) {
  const pre = order.status === 'preorder_open' || order.status === 'preorder_ready'
  const printer = useReceiptPrinter()
  const { print } = printer
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (outOfReach(box.current)) return // P on another tab must not print this receipt
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault()
        if (!e.repeat) void print(order.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [order.id, print])
  return (
    <div ref={box} className="flex flex-col gap-3 rounded-lg border border-ok bg-ok-soft p-4 tabular-nums" role="status">
      <div className="flex items-center gap-2 text-lg font-semibold text-ok">
        <IconCheck size={22} />
        {pre ? `Oldindan buyurtma qabul qilindi: ${order.number}` : `To'landi: ${order.number}`}
      </div>
      <div className="flex flex-col gap-1.5 text-ink">
        <Row label="Jami" value={formatMoney(order.amount_total)} strong />
        {pre && (
          <>
            <Row label="Depozit" value={formatMoney(order.deposit_total)} />
            <Row
              label="Olib ketishda to'lanadi"
              value={formatMoney(toTiyin(order.amount_total) - toTiyin(order.deposit_total))}
              strong
            />
          </>
        )}
        {toTiyin(order.due_amount) > 0n && <Row label="Nasiya" value={formatMoney(order.due_amount)} />}
      </div>
      {order.change && toTiyin(order.change) > 0n && (
        <div className="flex items-baseline justify-between gap-3 rounded-md bg-surface px-3 py-2 font-semibold text-ok">
          <span className="text-base">Qaytim</span>
          <span className="text-2xl">{formatMoney(order.change)}</span>
        </div>
      )}
      <ReceiptButton
        order={order}
        printer={printer}
        size="lg"
        className="touch-manipulation text-sm font-semibold active:scale-[0.98]"
      >
        <kbd className="ml-1 hidden rounded-sm border border-line bg-paper px-1.5 py-0.5 text-xs leading-none font-medium text-muted sm:inline">
          P
        </kbd>
      </ReceiptButton>
      {printer.blockedUrl && <BlockedReceiptLink url={printer.blockedUrl} />}
      <Button size="lg" onClick={onNext} autoFocus className="h-14 w-full touch-manipulation text-lg font-semibold active:scale-[0.98]">
        Yangi sotuv
        <kbd className="ml-1 hidden rounded-sm border border-on-coat/35 bg-on-coat/15 px-1.5 py-0.5 text-xs leading-none font-medium sm:inline">
          Enter
        </kbd>
      </Button>
    </div>
  )
}

/**
 * A discount on the whole receipt ("itogidan"): the cashier types the sum off, or the total the customer pays;
 * it is spread over the lines (each line then shows its own sum and %), so limits and receipts stay per line.
 */
function ReceiptDiscount({
  gross,
  discount,
  validCart,
}: {
  gross: bigint
  discount: bigint
  validCart: boolean
}) {
  const id = useId()
  const lines = useCart((s) => s.lines)
  const setDiscounts = useCart((s) => s.setDiscounts)
  const clearDiscounts = useCart((s) => s.clearDiscounts)
  const [by, setBy] = useState<'amount' | 'final'>('amount')
  const [text, setText] = useState('')
  const value = normalizeAmount(text)
  const typed = SUM.test(value) ? toTiyin(value) : null
  const off = typed === null ? null : by === 'amount' ? typed : gross - typed
  const inRange = validCart && off !== null && off >= 0n && off <= gross
  // spread now so each line gets its proportional share in whole so'm
  const spread = inRange ? spreadDiscount(lines, off, null) : null
  const ok = inRange && spread !== null
  const pct = inRange && gross > 0n ? Number((off * 10000n) / gross) / 100 : null

  const apply = () => {
    if (!spread) return
    setDiscounts(spread)
    setText('')
  }

  const quickPcts = [5, 10, 15, 20]
  const applyQuickPct = (p: number) => {
    if (!validCart || gross <= 0n) return
    const targetOff = (gross * BigInt(p)) / 100n
    const nextSpread = spreadDiscount(lines, targetOff, null)
    if (!nextSpread) return
    setDiscounts(nextSpread)
    setText('')
  }

  return (
    <form
      className="flex flex-col gap-1.5 rounded-md border border-line-soft p-2"
      onSubmit={(e) => {
        e.preventDefault()
        apply()
      }}
    >
      <Segmented
        legend="Umumiy chegirma (chekdan)"
        name="receipt-discount"
        size="sm"
        fullWidth
        value={by}
        onChange={(v) => {
          setBy(v)
          setText('')
        }}
        options={[
          { id: 'amount', label: "Chegirma, so'm" },
          { id: 'final', label: 'Yakuniy jami' },
        ]}
      />
      {quickPcts.length > 0 && (
        <div className="flex gap-1" role="group" aria-label="Tezkor chegirmalar">
          {quickPcts.map((p) => {
            const targetOff = gross > 0n ? (gross * BigInt(p)) / 100n : 0n
            const isActive = discount > 0n && gross > 0n && (discount >= targetOff ? discount - targetOff : targetOff - discount) <= 100n
            return (
              <button
                key={p}
                type="button"
                disabled={!validCart || gross <= 0n}
                onClick={() => applyQuickPct(p)}
                className={`h-8 flex-1 touch-manipulation rounded-sm border text-xs font-semibold tabular-nums transition-colors active:scale-95 disabled:opacity-45 ${
                  isActive
                    ? 'border-coat bg-coat-soft text-coat-strong'
                    : 'border-line bg-paper text-ink hover:border-coat hover:bg-coat-soft hover:text-coat-strong'
                }`}
              >
                {p}%
              </button>
            )
          })}
        </div>
      )}
      <div className="flex gap-1.5">
        <label htmlFor={id} className="sr-only">
          {by === 'amount' ? 'Umumiy chegirma summasi' : 'Yakuniy jami summa'}
        </label>
        <AmountInput
          decimals={2}
          id={id}
          value={text}
          placeholder={by === 'amount' ? 'masalan 20 000' : 'masalan 300 000'}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={(text !== '' && !ok) || undefined}
          className={`${FIELD} h-9! min-w-0 flex-1 text-right tabular-nums`}
        />
        <Button type="submit" size="sm" variant="secondary" disabled={!ok} className="h-9">
          Qo'llash
        </Button>
      </div>
      {discount > 0n && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            clearDiscounts()
            setText('')
          }}
          className="self-start text-danger hover:bg-danger-soft"
        >
          Chegirmani olib tashlash ({formatMoney(discount)})
        </Button>
      )}
      {text !== '' && (
        <p className={`text-xs tabular-nums ${ok ? 'text-muted' : 'text-danger'}`}>
          {ok
            ? `Chegirma ${formatMoney(off)} (${pct === null ? '' : formatPercent(String(pct))}), jami ${formatMoney(gross - off)}: qatorlarga taqsimlanadi`
            : !validCart
              ? "Avval savatdagi xatolarni to'g'rilang"
              : `0 dan ${formatMoney(gross)} gacha summa kiriting`}
        </p>
      )}
    </form>
  )
}
