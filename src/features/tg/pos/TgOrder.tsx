import { useIsMutating } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { useMe } from '@/api/auth'
import { errorMessage, uncertainMessage, UncertainResult } from '@/api/errors'
import { checkoutKey, type FromSafe, type OrderAction, useOrder, useOrderAction, useSessionSummary } from '@/api/pos'
import type { Order } from '@/api/types'
import { IconCheck, IconChevronLeft, IconCoins, IconRefresh, IconWallet } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Alert, Badge, Button, Card, ErrorState, SkeletonRows } from '@/components/ui'
import { DepositForm } from '@/features/pos/DepositForm'
import { allPayments, debtLeft, orderStateLabel, orderStateTone, paymentTitle, refundNotice } from '@/features/pos/orderLabels'
import { useCart } from '@/features/pos/cartStore'
import { RefundForm } from '@/features/pos/RefundForm'
import { useResell } from '@/features/pos/useResell'
import { useSafeCash } from '@/features/pos/useSafeCash'
import { formatDate, formatDateTimeShort, formatMoney, formatQty } from '@/lib/format'
import { toMilli, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { formatPhone } from '@/lib/phone'
import { toast } from '@/lib/toast'

import { askConfirm, haptic, hasBackButton } from '../telegram'
import { TgScreen } from '../TgScreen'
import { useBack, useTgPos } from './useTgPos'

const ACTION = 'h-13 w-full touch-manipulation text-base font-semibold'

/**
 * One order and what is still to be done with it: the rest of the money, a deposit, "ready", handing over, and a
 * refund (also with the goods put back into the cart) for whoever has the right to it. Cancelling a pre-order and
 * receipts stay on the computer.
 */
export function TgOrder({ id, onBack }: { id: string; onBack: () => void }) {
  const { register, session } = useTgPos()
  const navigate = useNavigate()
  const here = useLocation()
  const order = useOrder(id)
  const action = useOrderAction(session.id)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  const me = useMe().data
  const [form, setForm] = useState<null | 'deposit' | 'refund' | 'resell'>(null)
  const canBringIn = hasPerm(me, 'pos.session.manage')
  const safe = useSafeCash(canBringIn, 'Smena')
  const summary = useSessionSummary(session.id, form === 'refund' || form === 'resell', true)
  const resell = useResell(session.id, () => void navigate('/tg-staff/pos'))
  // while money is on its way there is no way back: the answer must be seen
  const back = () => {
    if (busy || resell.pending) return
    if (form) setForm(null)
    else onBack()
  }
  useBack(true, back)
  const o = order.data

  const open = (f: 'deposit' | 'refund' | 'resell') => {
    action.reset()
    safe.reset()
    setForm(f)
  }
  const openResell = async () => {
    if (await resell.mayReplaceCart()) open('resell')
  }
  const refundAndSell = (v: Omit<Extract<OrderAction, { kind: 'refund' }>, 'kind'>, extra?: FromSafe) => {
    if (!o) return
    const oldDraft = useCart.getState().draft
    action.mutate(
      { order: o, action: { kind: 'refund', ...v }, safe: extra },
      {
        // the form stays until the goods are in the cart
        onSuccess: () => {
          haptic('success')
          resell.load(o, v.lines, oldDraft)
        },
        onError: (err) => {
          if (err instanceof UncertainResult) setForm(null)
        },
      },
    )
  }
  const run = (a: OrderAction, text: (r: Order) => string, extra?: FromSafe) => {
    if (!o) return
    action.mutate(
      { order: o, action: a, safe: extra },
      {
        onSuccess: (r) => {
          setForm(null)
          haptic('success')
          toast.success(text(r))
        },
        // outcome unknown: the form goes away (no second deposit or refund), the message stays over the refreshed order
        onError: (err) => {
          if (err instanceof UncertainResult) setForm(null)
        },
      },
    )
  }
  const deliver = async () => {
    if (await askConfirm('Buyurtma mijozga topshirildimi?', `${o?.number}: ${o?.customer_name ?? 'Mijozsiz'}`, 'Ha, topshirildi'))
      run({ kind: 'deliver' }, () => 'Mijozga topshirildi')
  }
  const doing = (kind: OrderAction['kind']) => action.isPending && action.variables.action.kind === kind

  const pre = o?.status === 'preorder_open' || o?.status === 'preorder_ready'
  const deposit = o ? toTiyin(o.deposit_total) : 0n
  const left = o ? toTiyin(o.amount_total) - deposit : 0n
  const uncertain = uncertainMessage(action.error)
  const methods = register.methods.filter((m) => m.is_active)
  const paidAs = (p: Order['payments'][number]) => {
    const m = register.methods.find((x) => x.id === p.method_id)
    return m?.type === 'credit' ? paymentTitle(p.kind, m.type) : `${paymentTitle(p.kind, m?.type)}: ${m?.name ?? '—'}`
  }
  const canRefund =
    o?.order_type === 'sale' &&
    o.status === 'paid' &&
    hasPerm(me, 'pos.refund') &&
    o.lines.some((l) => toMilli(l.qty) > toMilli(l.qty_returned))

  return (
    <TgScreen
      title={o?.number ?? 'Buyurtma'}
      subtitle={o && formatDateTimeShort(o.created_at)}
      refreshing={order.isFetching}
      onRefresh={() => void order.refetch()}
    >
      {!hasBackButton() && (
        <Button variant="secondary" className="h-11 self-start" icon={<IconChevronLeft size={18} />} disabled={busy} onClick={back}>
          Ro'yxatga
        </Button>
      )}
      {order.isPending ? (
        <SkeletonRows rows={6} />
      ) : !o ? (
        <ErrorState message={errorMessage(order.error)} onRetry={() => void order.refetch()} />
      ) : (
        <>
          {uncertain && !form && <Alert>{uncertain}</Alert>}
          <Card className="flex flex-col gap-3 p-4">
            <div>
              <p className="font-semibold break-words text-ink">{o.customer_name ?? 'Mijozsiz'}</p>
              {o.customer_phone && (
                <a href={`tel:${o.customer_phone}`} className="inline-flex min-h-8 items-center text-sm text-coat-strong tabular-nums">
                  {formatPhone(o.customer_phone)}
                </a>
              )}
            </div>
            <div>
              <Badge tone={orderStateTone(o)}>{orderStateLabel(o)}</Badge>
            </div>
            <dl className="flex flex-col gap-1.5 text-sm tabular-nums">
              <Line label="Jami" value={formatMoney(o.amount_total)} strong={!pre} />
              {deposit > 0n && <Line label="Olingan depozit" value={formatMoney(deposit)} />}
              {pre && <Line label="Olib ketishda to'lanadi" value={formatMoney(left)} strong />}
              {toTiyin(o.due_amount) > 0n && <Line label="Qarzga" value={formatMoney(o.due_amount)} />}
              {toTiyin(o.due_amount) > 0n && <Line label="Qarz qoldig'i" value={formatMoney(debtLeft(o))} strong />}
              {o.expected_date && <Line label="Tayyor bo'lish sanasi" value={formatDate(o.expected_date)} />}
              {o.master_name && <Line label="Usta" value={o.master_name} />}
              {o.note && <Line label="Izoh" value={o.note} />}
            </dl>
          </Card>

          <div className="flex flex-col gap-2.5 empty:hidden">
            {pre && (
              <Button
                size="lg"
                className={ACTION}
                icon={<IconWallet size={18} />}
                disabled={busy}
                onClick={() => void navigate(`/tg-staff/pos/pay/${o.id}`, { state: { back: here.pathname + here.search } })}
              >
                Qolganini to'lash va berish
              </Button>
            )}
            {o.order_type === 'sale' && o.status === 'paid' && o.delivery_status !== 'delivered' && (
              <Button
                size="lg"
                className={ACTION}
                icon={<IconCheck size={18} />}
                loading={doing('deliver')}
                disabled={busy}
                onClick={() => void deliver()}
              >
                Topshirish
              </Button>
            )}
            {o.status === 'preorder_open' && (
              <Button
                size="lg"
                variant="secondary"
                className={ACTION}
                icon={<IconCheck size={18} />}
                loading={doing('ready')}
                disabled={busy}
                onClick={() => run({ kind: 'ready' }, () => 'Tayyor deb belgilandi')}
              >
                Tayyor
              </Button>
            )}
            {o.status === 'preorder_open' && left > 0n && (
              <Button
                size="lg"
                variant="secondary"
                className={ACTION}
                icon={<IconCoins size={18} />}
                disabled={busy}
                onClick={() => open('deposit')}
              >
                Depozit qo'shish
              </Button>
            )}
            {canRefund && (
              <>
                <Button
                  size="lg"
                  variant="secondary"
                  className={ACTION}
                  icon={<IconRefresh size={18} />}
                  disabled={busy}
                  onClick={() => void openResell()}
                >
                  Qaytarib, qayta sotish
                </Button>
                <Button size="lg" variant="danger" className={ACTION} disabled={busy} onClick={() => open('refund')}>
                  Qaytarish
                </Button>
              </>
            )}
          </div>

          <Card>
            <dl className="flex flex-col gap-2 p-4 text-sm tabular-nums" aria-label="Mahsulotlar">
              {o.lines.map((l) => (
                <Line key={l.id} label={`${l.variant_name ?? ''}\u00a0×\u00a0${formatQty(l.qty)}`} value={formatMoney(l.subtotal)} />
              ))}
            </dl>
            {allPayments(o).length > 0 && (
              <dl className="flex flex-col gap-2 border-t border-line-soft p-4 text-sm tabular-nums" aria-label="To'lovlar">
                {allPayments(o).map((p) => (
                  <Line
                    key={p.id}
                    label={paidAs(p)}
                    value={formatMoney(p.amount)}
                    strong
                  />
                ))}
              </dl>
            )}
          </Card>

          <Modal open={form === 'deposit'} onClose={back} title="Depozit qo'shish" description={`${o.number} · ${o.customer_name ?? 'Mijozsiz'}`}>
            <DepositForm
              order={o}
              methods={methods}
              pending={action.isPending}
              error={uncertain}
              submitLabel="Depozitni olish"
              onSubmit={(v) => run({ kind: 'deposit', ...v }, () => 'Depozit qabul qilindi')}
            />
          </Modal>
          <Modal
            open={form === 'refund' || form === 'resell'}
            onClose={back}
            size="lg"
            title={form === 'resell' ? 'Qaytarib, qayta sotish' : 'Qaytarish'}
            description={
              form === 'resell'
                ? `${o.number}. Avval pul qaytariladi, keyin shu tovarlar savatga tushadi va yangi chek bilan to'lanadi`
                : `${o.number} · ${o.customer_name ?? 'Mijozsiz'}`
            }
          >
            <RefundForm
              order={o}
              methods={methods}
              drawer={{ cash: summary.data?.expected_cash ?? null, canBringIn }}
              pending={action.isPending || resell.pending}
              submitLabel={form === 'resell' ? 'Qaytarib, savatga' : 'Qaytarish'}
              error={uncertain ?? safe.leftover(action.error)}
              onCancel={back}
              onSubmit={(v, told) => {
                if (form === 'resell') refundAndSell(v, safe.fromSafe(told))
                else run({ kind: 'refund', ...v }, refundNotice, safe.fromSafe(told))
              }}
            />
          </Modal>
        </>
      )}
    </TgScreen>
  )
}

function Line({ label, value, strong = false }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'font-semibold text-ink' : 'text-muted'}`}>
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="max-w-[60%] shrink-0 text-right break-words">{value}</dd>
    </div>
  )
}
