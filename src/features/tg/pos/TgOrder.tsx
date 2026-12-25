import { useIsMutating } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { errorMessage, uncertainMessage, UncertainResult } from '@/api/errors'
import { checkoutKey, type OrderAction, useOrder, useOrderAction } from '@/api/pos'
import { IconCheck, IconChevronLeft, IconCoins, IconWallet } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Alert, Badge, Button, Card, ErrorState, SkeletonRows } from '@/components/ui'
import { DepositForm } from '@/features/pos/DepositForm'
import { orderStateLabel, orderStateTone, PAYMENT_KIND } from '@/features/pos/orderLabels'
import { formatDate, formatDateTimeShort, formatMoney, formatQty } from '@/lib/format'
import { toTiyin } from '@/lib/money'
import { formatPhone } from '@/lib/phone'
import { toast } from '@/lib/toast'

import { askConfirm, haptic, hasBackButton } from '../telegram'
import { TgScreen } from '../TgScreen'
import { useBack, useTgPos } from './useTgPos'

const ACTION = 'h-13 w-full touch-manipulation text-base font-semibold'

/**
 * One order and what is still to be done with it: the rest of the money, a deposit, "ready", handing over.
 * Money going back to the customer (a refund, a cancelled pre-order) and receipts stay on the computer.
 */
export function TgOrder({ id, onBack }: { id: string; onBack: () => void }) {
  const { register, session } = useTgPos()
  const navigate = useNavigate()
  const here = useLocation()
  const order = useOrder(id)
  const action = useOrderAction(session.id)
  const busy = useIsMutating({ mutationKey: checkoutKey }) > 0
  const [adding, setAdding] = useState(false)
  // while money is on its way there is no way back: the answer must be seen
  const back = () => {
    if (busy) return
    if (adding) setAdding(false)
    else onBack()
  }
  useBack(true, back)
  const o = order.data

  const run = (a: OrderAction, text: string) => {
    if (!o) return
    action.mutate(
      { order: o, action: a },
      {
        onSuccess: () => {
          setAdding(false)
          haptic('success')
          toast.success(text)
        },
        // outcome unknown: the form goes away (no second deposit), the message stays over the refreshed order
        onError: (err) => {
          if (err instanceof UncertainResult) setAdding(false)
        },
      },
    )
  }
  const deliver = async () => {
    if (await askConfirm('Buyurtma mijozga topshirildimi?', `${o?.number}: ${o?.customer_name ?? 'Mijozsiz'}`, 'Ha, topshirildi'))
      run({ kind: 'deliver' }, 'Mijozga topshirildi')
  }
  const doing = (kind: OrderAction['kind']) => action.isPending && action.variables.action.kind === kind

  const pre = o?.status === 'preorder_open' || o?.status === 'preorder_ready'
  const deposit = o ? toTiyin(o.deposit_total) : 0n
  const left = o ? toTiyin(o.amount_total) - deposit : 0n
  const uncertain = uncertainMessage(action.error)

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
          {uncertain && !adding && <Alert>{uncertain}</Alert>}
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
              {toTiyin(o.due_amount) > 0n && <Line label="Nasiyaga" value={formatMoney(o.due_amount)} strong />}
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
                onClick={() => run({ kind: 'ready' }, 'Tayyor deb belgilandi')}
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
                onClick={() => {
                  action.reset()
                  setAdding(true)
                }}
              >
                Depozit qo'shish
              </Button>
            )}
          </div>

          <Card>
            <dl className="flex flex-col gap-2 p-4 text-sm tabular-nums" aria-label="Mahsulotlar">
              {o.lines.map((l) => (
                <Line key={l.id} label={`${l.variant_name ?? ''}\u00a0×\u00a0${formatQty(l.qty)}`} value={formatMoney(l.subtotal)} />
              ))}
            </dl>
            {o.payments.length > 0 && (
              <dl className="flex flex-col gap-2 border-t border-line-soft p-4 text-sm tabular-nums" aria-label="To'lovlar">
                {o.payments.map((p) => (
                  <Line
                    key={p.id}
                    label={`${PAYMENT_KIND[p.kind]}: ${register.methods.find((m) => m.id === p.method_id)?.name ?? '—'}`}
                    value={formatMoney(p.amount)}
                    strong
                  />
                ))}
              </dl>
            )}
          </Card>

          <Modal open={adding} onClose={back} title="Depozit qo'shish" description={`${o.number} · ${o.customer_name ?? 'Mijozsiz'}`}>
            <DepositForm
              order={o}
              methods={register.methods.filter((m) => m.is_active)}
              pending={action.isPending}
              error={uncertain}
              submitLabel="Depozitni olish"
              onSubmit={(v) => run({ kind: 'deposit', ...v }, 'Depozit qabul qilindi')}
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
