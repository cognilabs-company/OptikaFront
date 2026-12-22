import { useIsMutating } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'

import { useMe } from '@/api/auth'
import { UncertainResult, errorMessage } from '@/api/errors'
import { checkoutKey, useCancelDraft, useOrder, useOrderAction, usePayOrder } from '@/api/pos'
import type { Order, Register, Session } from '@/api/types'
import { IconEdit, IconPrinter, IconUser } from '@/components/icons'
import { Select } from '@/components/Select'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Card, ErrorState, PageSpinner } from '@/components/ui'
import { cartSignature, useCart } from '@/features/pos/cartStore'
import { PaymentForm } from '@/features/pos/Checkout'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'
import { BlockedReceiptLink } from '@/features/pos/BlockedReceiptLink'
import { DepositForm } from '@/features/pos/DepositForm'
import { ExamPrintLink } from '@/features/pos/ExamCard'
import { PAYMENT_KIND, cashFirst, orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { OrderMetaForm } from '@/features/pos/OrderMetaForm'
import { RefundForm } from '@/features/pos/RefundForm'
import { confirmAction } from '@/lib/confirm'
import { formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { useReceiptPrinter } from '@/lib/receiptPrinter'
import { toast } from '@/lib/toast'
import { toMilli, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { ScrollArea } from '@/components/ScrollArea'
import { formatPhone } from '@/lib/phone'

type Panel = null | 'pay' | 'deposit' | 'refund' | 'resell' | 'cancel'

export function OrderDetail({
  orderId,
  register,
  session,
  onOpen,
  onResell,
  onGoToSale,
}: {
  orderId: string
  register: Register
  session: Session
  onOpen: (id: string) => void
  onResell?: (order: Order, lines: { line_id: string; qty: string }[]) => void
  onGoToSale?: () => void
}) {
  const id = useId()
  const me = useMe().data
  const q = useOrder(orderId)
  const action = useOrderAction(session.id)
  const pay = usePayOrder(session.id)
  const cancelDraft = useCancelDraft(session.id)
  const [panel, setPanel] = useState<Panel>(null)
  const [editingMeta, setEditingMeta] = useState(false)
  const [notice, setNotice] = useState<{ text: string; receipt?: { id: string; label: string } } | null>(null)
  const printer = useReceiptPrinter()
  const noticeRef = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // any checkout work (here or on the Sale tab) locks these buttons: one money action at a time
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0

  if (q.isPending) return <PageSpinner compact />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  const o = q.data
  const methods = register.methods.filter((m) => m.is_active)
  const pre = o.status === 'preorder_open' || o.status === 'preorder_ready'
  const isDraft = o.status === 'draft'
  const left = toTiyin(o.amount_total) - toTiyin(o.deposit_total)
  const canRefund =
    o.order_type === 'sale' &&
    o.status === 'paid' &&
    hasPerm(me, 'pos.refund') &&
    o.lines.some((l) => toMilli(l.qty) > toMilli(l.qty_returned))
  const canDeliver = o.order_type === 'sale' && o.status === 'paid' && o.delivery_status !== 'delivered'
  const methodName = (mid: string) => register.methods.find((m) => m.id === mid)?.name ?? '—'

  const onCancelDraft = async () => {
    const ok = await confirmAction({
      title: 'Qoralama bekor qilinsinmi?',
      message: `${o.number} qoralamasi bekor qilinadi.`,
      confirmLabel: 'Ha, bekor qilish',
      tone: 'danger',
    })
    if (!ok) return
    cancelDraft.mutate(o.id, {
      onSuccess: () => {
        if (useCart.getState().draft?.id === o.id) useCart.getState().dropDraft()
        done(`Qoralama bekor qilindi: ${o.number}`)
      },
    })
  }

  const isStaleCurrentCartDraft = (idToCheck: string): boolean => {
    const cart = useCart.getState()
    return cart.draft?.id === idToCheck && cart.draftOf !== cartSignature(cart)
  }

  const onOpenPay = () => {
    if (isDraft && isStaleCurrentCartDraft(o.id)) {
      toast.warning("Savat o'zgargan — to'lashdan oldin Sotuv bo'limida qoralamani yangilang")
      onGoToSale?.()
      return
    }
    open('pay')
  }

  const onOpenResell = async () => {
    const cart = useCart.getState()
    if (cart.lines.length > 0 || cart.draft !== null) {
      const ok = await confirmAction({
        title: 'Savatda tugallanmagan sotuv bor',
        message: cart.draft
          ? `Hozirgi savat va ${cart.draft.number} qoralamasi bekor qilinib, o'rniga qaytarilgan tovarlar yuklanadi. Davom etasizmi?`
          : "Hozirgi savat tozalanib, o'rniga qaytarilgan tovarlar yuklanadi. Davom etasizmi?",
        confirmLabel: 'Ha, almashtirish',
        tone: 'danger',
      })
      if (!ok) return
    }
    open('resell')
  }

  const open = (p: Panel) => {
    action.reset()
    pay.reset()
    cancelDraft.reset()
    setNotice(null)
    setPanel(p)
  }
  const done = (text: string, receipt?: { id: string; label: string }) => {
    setPanel(null)
    setNotice({ text, receipt })
    toast.success(text)
    requestAnimationFrame(() => noticeRef.current?.focus())
  }
  const close = () => {
    setPanel(null)
    heading.current?.focus()
  }
  /** Outcome unknown: the form goes away (no second submit), the refreshed order is on screen with the message. */
  const onError = (err: unknown) => {
    if (err instanceof UncertainResult) setPanel(null)
  }
  const run = (a: Parameters<typeof action.mutate>[0]['action'], text: (r: Order) => string) =>
    action.mutate(
      { order: o, action: a },
      {
        onSuccess: (r) =>
          done(
            text(r),
            a.kind === 'refund'
              ? { id: r.id, label: 'Qaytarish cheki' }
              : a.kind === 'deposit'
                ? { id: r.id, label: 'Chek' }
                : undefined,
          ),
        onError,
      },
    )

  return (
    <Card as="article" className="flex flex-col gap-4 p-4" aria-labelledby={`${id}-h`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h3 id={`${id}-h`} ref={heading} tabIndex={-1} className="text-xl font-semibold text-ink outline-none">
              {o.number}
            </h3>
            <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted tabular-nums">{formatDateTime(o.created_at)}</p>
        </div>
        {o.status === 'paid' && hasPerm(me, 'pos.order.edit') && (
          <Button variant="secondary" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditingMeta(true)}>
            Ma'lumotni o'zgartirish
          </Button>
        )}
      </header>
      {editingMeta && <OrderMetaForm order={o} register={register} onClose={() => setEditingMeta(false)} />}

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted">Mijoz</dt>
        <dd className="flex items-center gap-1.5 text-ink">
          <IconUser size={14} className="text-muted" />
          <span>
            {o.customer_name ?? 'Mijozsiz'}
            {o.customer_phone && <span className="text-muted tabular-nums"> · {formatPhone(o.customer_phone)}</span>}
          </span>
        </dd>
        {o.expected_date && (
          <>
            <dt className="text-muted">Tayyor bo'lish sanasi</dt>
            <dd className="tabular-nums">{formatDate(o.expected_date)}</dd>
          </>
        )}
        {o.seller_name && (
          <>
            <dt className="text-muted">Sotuvchi</dt>
            <dd>{o.seller_name}</dd>
          </>
        )}
        {o.master_name && (
          <>
            <dt className="text-muted">Usta</dt>
            <dd>{o.master_name}</dd>
          </>
        )}
        {o.note && (
          <>
            <dt className="text-muted">Izoh</dt>
            <dd className="whitespace-pre-wrap text-ink">{o.note}</dd>
          </>
        )}
        {o.doctor_name && (
          <>
            <dt className="text-muted">Shifokor</dt>
            <dd>
              {o.doctor_name}
              {o.diagnosis_type && <span className="text-muted"> · {DIAGNOSIS[o.diagnosis_type]}</span>}
            </dd>
          </>
        )}
        {o.exams.length > 0 && (
          <>
            <dt className="text-muted">Retsept</dt>
            <dd className="flex flex-wrap gap-x-3">
              {o.exams.map((e) => (
                <ExamPrintLink key={e.id} exam={e} />
              ))}
            </dd>
          </>
        )}
      </dl>

      {o.return_of_id && (
        <Button variant="secondary" className="self-start" onClick={() => onOpen(o.return_of_id ?? '')}>
          Asl buyurtmani ochish
        </Button>
      )}

      {/* always mounted: text put into an existing live region is announced */}
      <div role="status" ref={noticeRef} tabIndex={-1} className="outline-none">
        {notice && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-ok/30 bg-ok-soft px-3 py-2 text-sm text-ok">
            <span className="font-medium">{notice.text}</span>
            {notice.receipt && (
              <button
                type="button"
                disabled={printer.pending}
                onClick={() => notice.receipt && void printer.print(notice.receipt.id)}
                className="font-medium text-coat hover:underline disabled:cursor-wait disabled:opacity-60"
              >
                {printer.pending ? 'Chop etilmoqda…' : notice.receipt.label}
              </button>
            )}
          </div>
        )}
      </div>
      {printer.blockedUrl && <BlockedReceiptLink url={printer.blockedUrl} />}

      <ScrollArea className={`${WRAP} relative`}>
        <table className={`${TABLE} min-w-[22rem]!`}>
          <caption className="sr-only">Tovarlar</caption>
          <thead>
            <tr>
              <th className={TH}>Tovar</th>
              <th className={`${TH} text-right`}>Soni</th>
              <th className={`${TH} text-right`}>Summa</th>
            </tr>
          </thead>
          <tbody>
            {o.lines.map((l) => (
              <tr key={l.id} className="align-top">
                <td className={TD}>
                  <span className="font-medium text-ink">{l.variant_name}</span>
                  {toTiyin(l.discount_pct) > 0n && (
                    <span className="text-muted"> · chegirma {formatQty(l.discount_pct)}%</span>
                  )}
                  {toMilli(l.qty_returned) > 0n && (
                    <span className="block text-xs text-warn">Qaytarilgan: {formatQty(l.qty_returned)}</span>
                  )}
                  {o.order_type === 'sale' && o.status === 'paid' && toMilli(l.qty_delivered) < toMilli(l.qty) && (
                    <span className="block text-xs text-warn">Topshirilgan: {formatQty(l.qty_delivered)}</span>
                  )}
                </td>
                <td className={`${TD} ${NUM}`}>{formatQty(l.qty)}</td>
                <td className={`${TD} ${NUM} whitespace-nowrap`}>{formatMoney(l.subtotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>

      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 rounded-md bg-paper px-3 py-3 text-sm tabular-nums">
        <dt className="self-center text-muted">Jami</dt>
        <dd className="text-right text-xl font-semibold text-ink">{formatMoney(o.amount_total)}</dd>
        {toTiyin(o.deposit_total) > 0n && (
          <>
            <dt className="text-muted">Depozit</dt>
            <dd className="text-right">{formatMoney(o.deposit_total)}</dd>
          </>
        )}
        {pre && (
          <>
            <dt className="font-medium text-ink">Olib ketishda to'lanadi</dt>
            <dd className="text-right font-semibold">{formatMoney(left)}</dd>
          </>
        )}
        {toTiyin(o.due_amount) > 0n && (
          <>
            <dt className="text-muted">Nasiyaga</dt>
            <dd className="text-right text-warn">{formatMoney(o.due_amount)}</dd>
          </>
        )}
      </dl>

      {o.payments.length > 0 && (
        <details className="group rounded-md border border-line text-sm">
          <summary className="cursor-pointer px-3 py-2 font-medium text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-coat">
            To'lovlar ({o.payments.length})
          </summary>
          <ul className="flex flex-col divide-y divide-line-soft border-t border-line-soft">
            {o.payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-3 px-3 py-2 tabular-nums">
                <span className="text-muted">
                  {PAYMENT_KIND[p.kind]}, {methodName(p.method_id)} · {formatDateTime(p.paid_at)}
                </span>
                <span className="font-medium whitespace-nowrap text-ink">{formatMoney(p.amount)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {action.error && panel === null && <Alert>{errorMessage(action.error)}</Alert>}
      {cancelDraft.error && panel === null && <Alert>{errorMessage(cancelDraft.error)}</Alert>}
      {pay.error instanceof UncertainResult && panel === null && <Alert>{errorMessage(pay.error)}</Alert>}

      {isDraft && (
        <p className="rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn">
          Qoralama: sotuv hali yakunlanmagan. Shu yerning o'zida to'lang yoki bekor qiling.
        </p>
      )}

      {panel === null && (
        <div className="flex flex-wrap gap-2 border-t border-line-soft pt-4">
          {isDraft && (
            <>
              <Button onClick={onOpenPay} disabled={busy}>
                To'lash
              </Button>
              <Button
                variant="danger"
                onClick={() => void onCancelDraft()}
                loading={cancelDraft.isPending}
                disabled={busy}
              >
                Bekor qilish
              </Button>
            </>
          )}
          {pre && (
            <Button onClick={() => open('pay')} disabled={busy}>
              Qolganini to'lash va berish
            </Button>
          )}
          {o.status === 'preorder_open' && (
            <>
              <Button
                variant="secondary"
                loading={action.isPending && action.variables.action.kind === 'ready'}
                disabled={busy}
                onClick={() => run({ kind: 'ready' }, () => 'Tayyor deb belgilandi')}
              >
                Tayyor
              </Button>
              {left > 0n && (
                <Button variant="secondary" onClick={() => open('deposit')} disabled={busy}>
                  Depozit qo'shish
                </Button>
              )}
            </>
          )}
          {canDeliver && (
            <Button
              loading={action.isPending && action.variables.action.kind === 'deliver'}
              disabled={busy}
              onClick={() => run({ kind: 'deliver' }, () => 'Mijozga topshirildi')}
            >
              Topshirish
            </Button>
          )}
          {canRefund && (
            <>
              <Button variant="danger" onClick={() => open('refund')} disabled={busy}>
                Qaytarish
              </Button>
              {onResell && (
                <Button variant="secondary" onClick={() => void onOpenResell()} disabled={busy}>
                  Qaytarib, qayta sotish
                </Button>
              )}
            </>
          )}
          {pre && (
            <Button variant="danger" onClick={() => open('cancel')} disabled={busy}>
              Bekor qilish
            </Button>
          )}
          {(o.status === 'paid' || pre || o.order_type === 'return') && (
            <Button
              variant="secondary"
              loading={printer.pending}
              icon={<IconPrinter size={16} />}
              onClick={() => void printer.print(o.id)}
            >
              Chek
            </Button>
          )}
        </div>
      )}

      {panel === 'pay' && (
        <PanelBox title={isDraft ? "Qoralamani to'lash" : "Qolgan summani to'lash"} onClose={close} disabled={busy}>
          <PaymentForm
            order={o}
            methods={methods}
            hasCustomer={o.customer_id !== null}
            pending={pay.isPending}
            error={pay.error ? errorMessage(pay.error) : null}
            onPay={(payments) => {
              if (isDraft && isStaleCurrentCartDraft(o.id)) {
                toast.warning("Savat o'zgargan — to'lashdan oldin Sotuv bo'limida qoralamani yangilang")
                onGoToSale?.()
                return
              }
              pay.mutate(
                { orderId: o.id, payments },
                {
                  onSuccess: (r) => {
                    if (isDraft && useCart.getState().draft?.id === o.id) useCart.getState().reset()
                    done(
                      r.change && toTiyin(r.change) > 0n ? `To'landi. Qaytim: ${formatMoney(r.change)}` : "To'landi",
                      { id: r.id, label: 'Chek' },
                    )
                  },
                },
              )
            }}
          />
        </PanelBox>
      )}
      {panel === 'deposit' && (
        <PanelBox title="Depozit qo'shish" onClose={close} disabled={busy}>
          <DepositForm
            order={o}
            methods={methods}
            pending={action.isPending}
            error={action.error ? errorMessage(action.error) : null}
            submitLabel="Depozitni olish"
            onSubmit={(v) => run({ kind: 'deposit', ...v }, () => 'Depozit qabul qilindi')}
          />
        </PanelBox>
      )}
      {(panel === 'refund' || panel === 'resell') && (
        <PanelBox
          title={panel === 'resell' ? 'Qaytarib, qayta sotish' : 'Qaytarish'}
          onClose={close}
          disabled={busy}
        >
          <RefundForm
            order={o}
            methods={methods}
            pending={action.isPending || cancelDraft.isPending}
            error={action.error ? errorMessage(action.error) : null}
            submitLabel={panel === 'resell' ? 'Qaytarish va savatga yuklash' : 'Qaytarish'}
            hint={
              panel === 'resell'
                ? 'Qaytarish tugagach, ushbu tovarlar yangi sotuv uchun savatga avtomatik yuklanadi.'
                : undefined
            }
            onCancel={close}
            onSubmit={(v) => {
              if (panel !== 'resell') {
                run({ kind: 'refund', ...v }, (r) => `Qaytarish rasmiylashtirildi: ${r.number}`)
                return
              }
              const oldDraft = useCart.getState().draft
              action.mutate(
                { order: o, action: { kind: 'refund', ...v } },
                {
                  onSuccess: () => {
                    const proceed = () => {
                      toast.success('Qaytarildi — tovarlar savatga yuklandi')
                      onResell?.(o, v.lines)
                    }
                    if (!oldDraft) {
                      proceed()
                      return
                    }
                    cancelDraft.mutate(oldDraft.id, {
                      onSuccess: proceed,
                      onError: () => {
                        toast.warning(`${oldDraft.number} qoralamasini bekor qilib bo'lmadi — Smenalar bo'limidan yoping`)
                        proceed()
                      },
                    })
                  },
                  onError,
                },
              )
            }}
          />
        </PanelBox>
      )}
      {panel === 'cancel' && (
        <PanelBox title="Buyurtmani bekor qilish" onClose={close} disabled={busy}>
          <CancelForm
            order={o}
            methods={cashFirst(methods.filter((m) => m.type !== 'credit'))}
            pending={action.isPending}
            error={action.error ? errorMessage(action.error) : null}
            onSubmit={(methodId) =>
              run({ kind: 'cancel', method_id: methodId }, () =>
                toTiyin(o.deposit_total) > 0n ? 'Bekor qilindi, depozit qaytarildi' : 'Bekor qilindi',
              )
            }
          />
        </PanelBox>
      )}
    </Card>
  )
}

function PanelBox({
  title,
  onClose,
  disabled,
  children,
}: {
  title: string
  onClose: () => void
  disabled: boolean
  children: React.ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 rounded-md border border-line bg-paper p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 id={id} className="font-semibold text-ink">
          {title}
        </h4>
        <Button variant="ghost" size="sm" onClick={onClose} disabled={disabled}>
          Yopish
        </Button>
      </div>
      {children}
    </section>
  )
}

function CancelForm({
  order,
  methods,
  pending,
  error,
  onSubmit,
}: {
  order: Order
  methods: Register['methods']
  pending: boolean
  error: string | null
  onSubmit: (methodId: string | undefined) => void
}) {
  const refund = toTiyin(order.deposit_total) > 0n
  const [methodId, setMethodId] = useState(methods[0]?.id ?? '')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit(refund ? methodId : undefined)
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 text-sm">
      {refund ? (
        <>
          <p>
            Mijozga depozit qaytariladi: <strong className="tabular-nums">{formatMoney(order.deposit_total)}</strong>
          </p>
          <Select
            label="Qaytarish usuli"
            value={methodId}
            onChange={setMethodId}
            options={methods.map((m) => ({ value: m.id, label: m.name }))}
          />
        </>
      ) : (
        <p>Buyurtma bekor qilinadi. Bu amalni qaytarib bo'lmaydi.</p>
      )}
      {error && <Alert>{error}</Alert>}
      <Button
        type="submit"
        variant="destructive"
        loading={pending}
        disabled={refund && !methodId}
        className="self-start"
      >
        {refund ? 'Bekor qilish va depozitni qaytarish' : 'Bekor qilish'}
      </Button>
    </form>
  )
}
