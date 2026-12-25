import { useIsMutating } from '@tanstack/react-query'
import { Fragment, useId, useRef, useState } from 'react'

import { useMe } from '@/api/auth'
import { UncertainResult, errorMessage, uncertainMessage } from '@/api/errors'
import {
  type FromSafe,
  checkoutKey,
  useCancelDraft,
  useOrder,
  useOrderAction,
  usePayOrder,
  useSessionSummary,
} from '@/api/pos'
import type { Order, Register, Session } from '@/api/types'
import {
  IconCheck,
  IconCoins,
  IconEdit,
  IconReceipt,
  IconRefresh,
  IconUser,
  IconWallet,
} from '@/components/icons'
import { Modal } from '@/components/Modal'
import { NUM, TABLE, TD, TH, WRAP } from '@/components/table'
import { Alert, Badge, Button, Card, ErrorState, PageSpinner } from '@/components/ui'
import { cartSignature, useCart } from '@/features/pos/cartStore'
import { PaymentForm } from '@/features/pos/Checkout'
import { DIAGNOSIS } from '@/features/pos/clinicLabels'
import { BlockedReceiptLink } from '@/features/pos/BlockedReceiptLink'
import { CancelOrderForm } from '@/features/pos/CancelOrderForm'
import { DepositForm } from '@/features/pos/DepositForm'
import { ExamPrintButton } from '@/features/exams/ExamPrintButton'
import { PAYMENT_KIND, hasReceipt, orderStateLabel, orderStateTone } from '@/features/pos/orderLabels'
import { OrderMetaForm } from '@/features/pos/OrderMetaForm'
import { RefundForm } from '@/features/pos/RefundForm'
import { confirmAction } from '@/lib/confirm'
import { formatDate, formatDateTime, formatMoney, formatQty } from '@/lib/format'
import { ReceiptButton } from '@/features/pos/ReceiptButton'
import { useReceiptPrinter } from '@/lib/receiptPrinter'
import { toast } from '@/lib/toast'
import { fromTiyin, toMilli, toTiyin } from '@/lib/money'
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
  startAtPay = false,
}: {
  orderId: string
  register: Register
  session: Session
  onOpen: (id: string) => void
  onResell?: (order: Order, lines: { line_id: string; qty: string }[]) => void
  onGoToSale?: () => void
  /** Opened from "To'lash" elsewhere: the payment window is up at once */
  startAtPay?: boolean
}) {
  const id = useId()
  const me = useMe().data
  const q = useOrder(orderId)
  const action = useOrderAction(session.id)
  const pay = usePayOrder(session.id)
  const cancelDraft = useCancelDraft(session.id)
  const [panel, setPanel] = useState<Panel>(startAtPay ? 'pay' : null)
  const [editingMeta, setEditingMeta] = useState(false)
  /** Cash this attempt already brought from the safe: it stays in the drawer even if the payout then fails. */
  const [broughtIn, setBroughtIn] = useState<bigint | null>(null)
  const summary = useSessionSummary(session.id, panel === 'refund' || panel === 'resell' || panel === 'cancel', true)
  const [notice, setNotice] = useState<{ text: string; receipt?: Order } | null>(null)
  const printer = useReceiptPrinter()
  const noticeRef = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // any checkout work (here or on the Sale tab) locks these buttons: one money action at a time
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0

  if (q.isPending) return <PageSpinner compact />
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  const o = q.data
  const methods = register.methods.filter((m) => m.is_active)
  const drawer = { cash: summary.data?.expected_cash ?? null, canBringIn: hasPerm(me, 'pos.session.manage') }
  const pre = o.status === 'preorder_open' || o.status === 'preorder_ready'
  const isDraft = o.status === 'draft'
  const left = toTiyin(o.amount_total) - toTiyin(o.deposit_total)
  const canRefund =
    o.order_type === 'sale' &&
    o.status === 'paid' &&
    hasPerm(me, 'pos.refund') &&
    o.lines.some((l) => toMilli(l.qty) > toMilli(l.qty_returned))
  const canDeliver = o.order_type === 'sale' && o.status === 'paid' && o.delivery_status !== 'delivered'
  const who = `${o.number} · ${o.customer_name ?? 'Mijozsiz'}`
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
    setBroughtIn(null)
    pay.reset()
    cancelDraft.reset()
    setNotice(null)
    setPanel(p)
  }
  /** `receipt`: the order whose receipt this action made (a refund makes a new order with its own). */
  const done = (text: string, receipt?: Order) => {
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
  /** `told`: what the form said will come from the safe. The server knows the real shortage: more than that is asked. */
  const fromSafe = (told: bigint): FromSafe | undefined => {
    setBroughtIn(null)
    return drawer.canBringIn
      ? {
          agree: async (short) =>
            short <= told + 100n || // the form's sum is an estimate, rounded a little differently
            confirmAction({
              title: 'Kassada naqd yetarli emas',
              message: `Seyfdan ${formatMoney(fromTiyin(short))} kassaga kiritilib, mijozga qaytarilsinmi?`,
              confirmLabel: 'Ha, seyfdan kiritish',
              tone: 'danger',
            }),
          brought: (short) => {
            setBroughtIn(short)
            toast.info(`Seyfdan kassaga ${formatMoney(fromTiyin(short))} kiritildi`)
          },
        }
      : undefined
  }
  // only what must stay on the screen until the cashier has acted on it; a plain refusal is said in a toast
  let actionError = uncertainMessage(action.error)
  // an unknown outcome (UncertainResult) is not "failed": it keeps its own words
  if (action.error && broughtIn !== null && actionError === null)
    actionError = `Seyfdan ${formatMoney(fromTiyin(broughtIn))} kassaga kiritildi, lekin qaytarish bajarilmadi: ${errorMessage(action.error)}. Pul kassada turibdi: qayta urinib ko'ring yoki uni «Smenalar» bo'limida «Olish (seyfga)» orqali qaytaring.`
  const run = (a: Parameters<typeof action.mutate>[0]['action'], text: (r: Order) => string, safe?: FromSafe) =>
    action.mutate(
      { order: o, action: a, safe },
      {
        onSuccess: (r) =>
          done(text(r), a.kind === 'refund' ? r : undefined),
        onError,
      },
    )

  const info: [string, React.ReactNode][] = []
  if (o.expected_date) info.push(["Tayyor bo'lish sanasi", <span className="tabular-nums">{formatDate(o.expected_date)}</span>])
  if (o.seller_name) info.push(['Sotuvchi', o.seller_name])
  if (o.master_name) info.push(['Usta', o.master_name])
  if (o.note) info.push(['Izoh', <span className="whitespace-pre-wrap">{o.note}</span>])
  if (o.doctor_name)
    info.push([
      'Shifokor',
      <>
        {o.doctor_name}
        {o.diagnosis_type && <span className="text-muted"> · {DIAGNOSIS[o.diagnosis_type]}</span>}
      </>,
    ])
  if (o.exams.length > 0)
    info.push([
      'Retsept',
      <span className="flex flex-wrap gap-x-3">
        {o.exams.map((e) => (
          <ExamPrintButton key={e.id} exam={e} look="link" />
        ))}
      </span>,
    ])

  const deposit = toTiyin(o.deposit_total)
  const owed = toTiyin(o.due_amount)
  // Escape, × and a click outside: never while the money is on its way
  const closeModal = () => {
    if (!busy) close()
  }

  return (
    <Card as="article" className="flex flex-col gap-3.5 p-4" aria-labelledby={`${id}-h`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 id={`${id}-h`} ref={heading} tabIndex={-1} className="text-xl font-semibold text-ink outline-none">
              {o.number}
            </h3>
            <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted tabular-nums">
            <IconUser size={14} />
            <span className="font-medium text-ink">{o.customer_name ?? 'Mijozsiz'}</span>
            {o.customer_phone && <span>· {formatPhone(o.customer_phone)}</span>}
            <span>· {formatDateTime(o.created_at)}</span>
          </p>
        </div>
        {o.status === 'paid' && hasPerm(me, 'pos.order.edit') && (
          <Button variant="secondary" size="sm" icon={<IconEdit size={14} />} onClick={() => setEditingMeta(true)}>
            Ma'lumotni o'zgartirish
          </Button>
        )}
      </header>
      {editingMeta && <OrderMetaForm order={o} register={register} onClose={() => setEditingMeta(false)} />}

      {/* always mounted: text put into an existing live region is announced */}
      <div role="status" ref={noticeRef} tabIndex={-1} className="outline-none empty:hidden">
        {notice && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-ok/30 bg-ok-soft px-3 py-2 text-sm text-ok">
            <span className="font-medium">{notice.text}</span>
            {/* this order's own receipt has its button below; a refund's is another order's */}
            {notice.receipt && notice.receipt.id !== o.id && (
              <ReceiptButton order={notice.receipt} printer={printer} size="sm" className="ml-auto" />
            )}
          </div>
        )}
      </div>
      {printer.blockedUrl && <BlockedReceiptLink url={printer.blockedUrl} />}
      {actionError && panel === null && <Alert>{actionError}</Alert>}
      {pay.error instanceof UncertainResult && panel === null && <Alert>{errorMessage(pay.error)}</Alert>}

      {/* the money and what can be done with it come first: no scrolling past the goods to reach a button */}
      <section aria-label="Summa va amallar" className="flex flex-col gap-3 rounded-md bg-paper p-3">
        <dl className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 tabular-nums">
          <Sum label="Jami" value={formatMoney(o.amount_total)} main={!pre} />
          {deposit > 0n && <Sum label="Depozit" value={formatMoney(o.deposit_total)} />}
          {pre && <Sum label="Olib ketishda to'lanadi" value={formatMoney(left)} main />}
          {owed > 0n && <Sum label="Nasiyaga" value={formatMoney(o.due_amount)} warn />}
        </dl>
        {isDraft && <p className="text-sm text-warn">Qoralama: sotuv hali yakunlanmagan. To'lang yoki bekor qiling.</p>}
        <div className="flex flex-wrap gap-2 empty:hidden">
          {isDraft && (
            <Button icon={<IconWallet size={16} />} onClick={onOpenPay} disabled={busy}>
              To'lash
            </Button>
          )}
          {pre && (
            <Button icon={<IconWallet size={16} />} onClick={() => open('pay')} disabled={busy}>
              Qolganini to'lash va berish
            </Button>
          )}
          {canDeliver && (
            <Button
              icon={<IconCheck size={16} />}
              loading={action.isPending && action.variables.action.kind === 'deliver'}
              disabled={busy}
              onClick={() => run({ kind: 'deliver' }, () => 'Mijozga topshirildi')}
            >
              Topshirish
            </Button>
          )}
          {o.status === 'preorder_open' && left > 0n && (
            <Button variant="secondary" icon={<IconCoins size={16} />} onClick={() => open('deposit')} disabled={busy}>
              Depozit qo'shish
            </Button>
          )}
          {o.status === 'preorder_open' && (
            <Button
              variant="secondary"
              icon={<IconCheck size={16} />}
              loading={action.isPending && action.variables.action.kind === 'ready'}
              disabled={busy}
              onClick={() => run({ kind: 'ready' }, () => 'Tayyor deb belgilandi')}
            >
              Tayyor
            </Button>
          )}
          {hasReceipt(o) && (
            // just paid here: printing is the next step, so it is the main button
            <ReceiptButton
              order={o}
              printer={printer}
              variant={o.status === 'paid' && notice?.receipt?.id === o.id ? 'primary' : 'secondary'}
            />
          )}
          {o.return_of_id && (
            <Button
              variant="secondary"
              icon={<IconReceipt size={16} />}
              onClick={() => onOpen(o.return_of_id ?? '')}
            >
              Asl buyurtmani ochish
            </Button>
          )}
          {canRefund && onResell && (
            <Button
              variant="secondary"
              icon={<IconRefresh size={16} />}
              onClick={() => void onOpenResell()}
              disabled={busy}
            >
              Qaytarib, qayta sotish
            </Button>
          )}
          {canRefund && (
            <Button variant="danger" onClick={() => open('refund')} disabled={busy}>
              Qaytarish
            </Button>
          )}
          {isDraft && (
            <Button
              variant="danger"
              onClick={() => void onCancelDraft()}
              loading={cancelDraft.isPending}
              disabled={busy}
            >
              Bekor qilish
            </Button>
          )}
          {pre && (
            <Button variant="danger" onClick={() => open('cancel')} disabled={busy}>
              Bekor qilish
            </Button>
          )}
        </div>
      </section>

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

      {info.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {info.map(([label, value]) => (
            <Fragment key={label}>
              <dt className="text-muted">{label}</dt>
              <dd className="text-ink">{value}</dd>
            </Fragment>
          ))}
        </dl>
      )}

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

      <Modal
        open={panel === 'pay' && (isDraft || pre)}
        onClose={closeModal}
        size="sm"
        title={isDraft ? "Qoralamani to'lash" : "Qolgan summani to'lash"}
        description={isDraft ? who : `${who}. To'langach, buyurtma mijozga topshiriladi`}
      >
        <PaymentForm
          order={o}
          methods={methods}
          hasCustomer={o.customer_id !== null}
          pending={pay.isPending}
          error={uncertainMessage(pay.error)}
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
                    r,
                  )
                },
              },
            )
          }}
        />
      </Modal>
      <Modal open={panel === 'deposit'} onClose={closeModal} size="sm" title="Depozit qo'shish" description={who}>
        <DepositForm
          order={o}
          methods={methods}
          pending={action.isPending}
          error={actionError}
          submitLabel="Depozitni olish"
          onSubmit={(v) => run({ kind: 'deposit', ...v }, () => 'Depozit qabul qilindi')}
        />
      </Modal>
      <Modal
        open={panel === 'refund' || panel === 'resell'}
        onClose={closeModal}
        size="lg"
        title={panel === 'resell' ? 'Qaytarib, qayta sotish' : 'Qaytarish'}
        description={
          panel === 'resell'
            ? `${who}. Avval pul qaytariladi, keyin shu tovarlar savatga tushadi va yangi chek bilan to'lanadi`
            : who
        }
      >
        <RefundForm
          order={o}
          methods={methods}
          drawer={drawer}
          pending={action.isPending || cancelDraft.isPending}
          error={actionError}
          submitLabel={panel === 'resell' ? 'Qaytarish va savatga yuklash' : 'Qaytarish'}
          onCancel={closeModal}
          onSubmit={(v, told) => {
            if (panel !== 'resell') {
              run({ kind: 'refund', ...v }, (r) => `Qaytarish rasmiylashtirildi: ${r.number}`, fromSafe(told))
              return
            }
            const oldDraft = useCart.getState().draft
            action.mutate(
              { order: o, action: { kind: 'refund', ...v }, safe: fromSafe(told) },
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
      </Modal>
      <Modal open={panel === 'cancel'} onClose={closeModal} size="sm" title="Buyurtmani bekor qilish" description={who}>
        <CancelOrderForm
          order={o}
          methods={methods}
          drawer={drawer}
          pending={action.isPending}
          error={actionError}
          onCancel={closeModal}
          onSubmit={(methodId, told) =>
            run(
              { kind: 'cancel', method_id: methodId },
              () => (deposit > 0n ? 'Bekor qilindi, depozit qaytarildi' : 'Bekor qilindi'),
              fromSafe(told),
            )
          }
        />
      </Modal>
    </Card>
  )
}

/** One figure of the order's money; `main` is the one the cashier says out loud. */
function Sum({ label, value, main = false, warn = false }: { label: string; value: string; main?: boolean; warn?: boolean }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-muted">{label}</dt>
      <dd
        className={`font-semibold whitespace-nowrap ${main ? 'text-2xl leading-tight' : 'text-base'} ${warn ? 'text-warn' : 'text-ink'}`}
      >
        {value}
      </dd>
    </div>
  )
}
