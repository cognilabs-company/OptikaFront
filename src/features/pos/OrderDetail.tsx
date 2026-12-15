import { useIsMutating } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'

import { useMe } from '@/api/auth'
import { UncertainResult, errorMessage } from '@/api/errors'
import { checkoutKey, receiptUrl, useOrder, useOrderAction, usePayOrder } from '@/api/pos'
import type { Order, Register, Session } from '@/api/types'
import { Alert, Button, PageSpinner } from '@/components/ui'
import { PaymentForm } from '@/features/pos/Checkout'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'
import { DepositForm } from '@/features/pos/DepositForm'
import { ExamPrintLink } from '@/features/pos/ExamCard'
import { PAYMENT_KIND, cashFirst, orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { RefundForm } from '@/features/pos/RefundForm'
import { formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { toMilli, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'

type Panel = null | 'pay' | 'deposit' | 'refund' | 'cancel'

export function OrderDetail({
  orderId,
  register,
  session,
  onOpen,
}: {
  orderId: string
  register: Register
  session: Session
  onOpen: (id: string) => void
}) {
  const id = useId()
  const me = useMe().data
  const q = useOrder(orderId)
  const action = useOrderAction(session.id)
  const pay = usePayOrder(session.id)
  const [panel, setPanel] = useState<Panel>(null)
  const [notice, setNotice] = useState<{ text: string; receipt?: { id: string; label: string } } | null>(null)
  const noticeRef = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // any checkout work (here or on the Sale tab) locks these buttons: one money action at a time
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0

  if (q.isPending) return <PageSpinner compact />
  if (q.isError) return <Alert>{errorMessage(q.error)}</Alert>
  const o = q.data
  const methods = register.methods.filter((m) => m.is_active)
  const pre = o.status === 'preorder_open' || o.status === 'preorder_ready'
  const left = toTiyin(o.amount_total) - toTiyin(o.deposit_total)
  const canRefund =
    o.order_type === 'sale' &&
    o.status === 'paid' &&
    hasPerm(me, 'pos.refund') &&
    o.lines.some((l) => toMilli(l.qty) > toMilli(l.qty_returned))
  const canDeliver = o.order_type === 'sale' && o.status === 'paid' && o.delivery_status !== 'delivered'
  const methodName = (mid: string) => register.methods.find((m) => m.id === mid)?.name ?? '—'

  const open = (p: Panel) => {
    action.reset()
    pay.reset()
    setNotice(null)
    setPanel(p)
  }
  const done = (text: string, receipt?: { id: string; label: string }) => {
    setPanel(null)
    setNotice({ text, receipt })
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
        onSuccess: (r) => done(text(r), a.kind === 'refund' ? { id: r.id, label: 'Qaytarish cheki' } : undefined),
        onError,
      },
    )

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-4" aria-labelledby={`${id}-h`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 id={`${id}-h`} ref={heading} tabIndex={-1} className="text-lg font-semibold text-ink outline-none">
            {o.number}
          </h3>
          <p className="text-sm text-muted">
            {formatDateTime(o.created_at)}
            {o.customer_name && ` · ${o.customer_name}`}
            {o.customer_phone && ` · ${o.customer_phone}`}
          </p>
          {o.expected_date && (
            <p className="text-sm text-muted">Tayyor bo'lish sanasi: {formatDate(o.expected_date)}</p>
          )}
        </div>
        <span className={`rounded px-2 py-1 text-xs font-medium ${orderStateTone(o)}`}>{orderStateLabel(o)}</span>
      </header>

      {(o.doctor_name || o.exams.length > 0) && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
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
      )}

      {o.return_of_id && (
        <Button variant="secondary" className="self-start" onClick={() => onOpen(o.return_of_id ?? '')}>
          Asl buyurtmani ochish
        </Button>
      )}

      {/* always mounted: text put into an existing live region is announced */}
      <div role="status" ref={noticeRef} tabIndex={-1} className="outline-none">
        {notice && (
          <div className="flex flex-wrap items-center gap-3 rounded-md bg-ok-soft px-3 py-2 text-sm text-ok">
            <span className="font-medium">{notice.text}</span>
            {notice.receipt && (
              <a
                href={receiptUrl(notice.receipt.id)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-coat-strong underline"
              >
                {notice.receipt.label}
              </a>
            )}
          </div>
        )}
      </div>

      <table className="w-full text-sm">
        <caption className="sr-only">Tovarlar</caption>
        <thead>
          <tr className="text-left text-muted">
            <th className="py-1 font-normal">Tovar</th>
            <th className="py-1 text-right font-normal">Soni</th>
            <th className="py-1 text-right font-normal">Summa</th>
          </tr>
        </thead>
        <tbody>
          {o.lines.map((l) => (
            <tr key={l.id} className="border-t border-line-soft align-top">
              <td className="py-1.5">
                {l.variant_name}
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
              <td className="py-1.5 text-right tabular-nums">{formatQty(l.qty)}</td>
              <td className="py-1.5 text-right tabular-nums">{formatMoney(l.subtotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm tabular-nums">
        <dt className="text-muted">Jami</dt>
        <dd className="text-right font-semibold">{formatMoney(o.amount_total)}</dd>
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
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">To'lovlar ({o.payments.length})</summary>
          <ul className="mt-1 flex flex-col gap-0.5">
            {o.payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-2 tabular-nums">
                <span>
                  {PAYMENT_KIND[p.kind]}, {methodName(p.method_id)} · {formatDateTime(p.paid_at)}
                </span>
                <span>{formatMoney(p.amount)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      {action.error && panel === null && <Alert>{errorMessage(action.error)}</Alert>}
      {pay.error instanceof UncertainResult && panel === null && <Alert>{errorMessage(pay.error)}</Alert>}

      {o.status === 'draft' && (
        <p className="rounded-md bg-paper px-3 py-2 text-sm text-muted">
          Qoralama: sotuv hali yakunlanmagan. Uni “Sotuv” bo'limida to'lang yoki “Smena” bo'limida bekor qiling.
        </p>
      )}

      {panel === null && (
        <div className="flex flex-wrap gap-2">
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
            <Button variant="secondary" onClick={() => open('refund')} disabled={busy}>
              Qaytarish
            </Button>
          )}
          {pre && (
            <Button variant="ghost" onClick={() => open('cancel')} disabled={busy}>
              Bekor qilish
            </Button>
          )}
          {(o.status === 'paid' || o.order_type === 'return') && (
            <a
              href={receiptUrl(o.id)}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md border border-field px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
            >
              Chek
            </a>
          )}
        </div>
      )}

      {panel === 'pay' && (
        <PanelBox title="Qolgan summani to'lash" onClose={close} disabled={busy}>
          <PaymentForm
            order={o}
            methods={methods}
            hasCustomer={o.customer_id !== null}
            pending={pay.isPending}
            error={pay.error ? errorMessage(pay.error) : null}
            onPay={(payments) =>
              pay.mutate(
                { orderId: o.id, payments },
                {
                  onSuccess: (r) =>
                    done(
                      r.change && toTiyin(r.change) > 0n ? `To'landi. Qaytim: ${formatMoney(r.change)}` : "To'landi",
                      { id: r.id, label: 'Chek' },
                    ),
                },
              )
            }
          />
        </PanelBox>
      )}
      {panel === 'deposit' && (
        <PanelBox title="Depozit qo'shish" onClose={close} disabled={busy}>
          <DepositForm
            order={o}
            register={register}
            methods={methods}
            pending={action.isPending}
            error={action.error ? errorMessage(action.error) : null}
            submitLabel="Depozitni olish"
            onSubmit={(v) => run({ kind: 'deposit', ...v }, () => 'Depozit qabul qilindi')}
          />
        </PanelBox>
      )}
      {panel === 'refund' && (
        <PanelBox title="Qaytarish" onClose={close} disabled={busy}>
          <RefundForm
            order={o}
            methods={methods}
            pending={action.isPending}
            error={action.error ? errorMessage(action.error) : null}
            onCancel={close}
            onSubmit={(v) => run({ kind: 'refund', ...v }, (r) => `Qaytarish rasmiylashtirildi: ${r.number}`)}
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
    </article>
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
    <section aria-labelledby={id} className="flex flex-col gap-3 border-t border-line pt-3">
      <div className="flex items-center justify-between">
        <h4 id={id} className="font-semibold text-ink">
          {title}
        </h4>
        <Button variant="ghost" className="px-2 py-1" onClick={onClose} disabled={disabled}>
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
  const id = useId()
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
          <label htmlFor={`${id}-m`} className="font-medium text-ink">
            Qaytarish usuli
          </label>
          <select
            id={`${id}-m`}
            value={methodId}
            onChange={(e) => setMethodId(e.target.value)}
            className="rounded-md border border-field bg-surface px-3 py-2 text-ink"
          >
            {methods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </>
      ) : (
        <p>Buyurtma bekor qilinadi. Bu amalni qaytarib bo'lmaydi.</p>
      )}
      {error && <Alert>{error}</Alert>}
      <Button type="submit" loading={pending} disabled={refund && !methodId} className="self-start">
        {refund ? 'Bekor qilish va depozitni qaytarish' : 'Bekor qilish'}
      </Button>
    </form>
  )
}
