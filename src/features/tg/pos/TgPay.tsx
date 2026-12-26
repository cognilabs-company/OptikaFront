import { type ReactNode, useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'

import { errorMessage, uncertainMessage } from '@/api/errors'
import { useOrder, usePayOrder } from '@/api/pos'
import type { Order } from '@/api/types'
import { IconCheck, IconChevronLeft } from '@/components/icons'
import { Segmented } from '@/components/Segmented'
import { Button, ErrorState, PageSpinner } from '@/components/ui'
import { PaymentForm } from '@/features/pos/Checkout'
import { DepositForm } from '@/features/pos/DepositForm'
import { useCheckout } from '@/features/pos/useCheckout'
import { formatMoney } from '@/lib/format'
import { toTiyin } from '@/lib/money'

import { hasBackButton, haptic } from '../telegram'
import { useBack, useTgPos } from './useTgPos'

/** Pays the cart. The cart must be saved and unchanged since; otherwise back to the sale. */
export function TgPay() {
  const { register, session } = useTgPos()
  const navigate = useNavigate()
  const sale = useCheckout(session)
  const { draft, done, customer } = sale
  const [mode, setMode] = useState<'pay' | 'preorder'>('pay')
  const methods = register.methods.filter((m) => m.is_active)
  const busy = sale.pay.isPending || sale.deposit.isPending
  const toSale = () => void navigate('/tg-staff/pos', { replace: true })

  if (done)
    return (
      <TgPaid
        order={done}
        onNext={() => {
          sale.next()
          toSale()
        }}
      />
    )
  if (!draft || !sale.fresh) return <Navigate to="/tg-staff/pos" replace />

  const canPreorder = register.preorder_enabled && customer !== null
  return (
    <PayScreen order={draft} busy={busy} onBack={toSale}>
      {canPreorder && (
        <Segmented
          legend="Sotuv turi"
          name="tg-sale-mode"
          size="md"
          fullWidth
          value={mode}
          onChange={setMode}
          disabled={busy}
          options={[
            { id: 'pay', label: "To'liq to'lov" },
            { id: 'preorder', label: 'Depozit' },
          ]}
        />
      )}
      {canPreorder && mode === 'preorder' ? (
        <DepositForm
          order={draft}
          methods={methods}
          pending={sale.deposit.isPending}
          error={uncertainMessage(sale.deposit.error)}
          submitLabel="Depozitni olish"
          onSubmit={(v) => sale.takeDeposit(draft, v)}
        />
      ) : (
        <PaymentForm
          touch
          order={draft}
          methods={methods}
          hasCustomer={customer !== null}
          initial={sale.kept}
          onChosen={sale.keep}
          pending={sale.pay.isPending}
          error={uncertainMessage(sale.pay.error)}
          onPay={(payments) => sale.payDraft(draft, payments)}
        />
      )}
    </PayScreen>
  )
}

/** Pays an unfinished sale or the rest of a pre-order (it may have been started on the till). */
export function TgPayOrder() {
  const { id = '' } = useParams()
  const { register, session } = useTgPos()
  const navigate = useNavigate()
  const order = useOrder(id)
  const pay = usePayOrder(session.id)
  const [paid, setPaid] = useState<Order | null>(null)
  const from = (useLocation().state as { back?: string } | null)?.back ?? '/tg-staff/pos/held'
  const toList = () => void navigate(from, { replace: true })
  const o = order.data

  if (paid) return <TgPaid order={paid} onNext={() => void navigate('/tg-staff/pos', { replace: true })} />
  if (!o)
    return (
      <PayScreen busy={false} onBack={toList}>
        {order.isError ? <ErrorState message={errorMessage(order.error)} onRetry={() => void order.refetch()} /> : <PageSpinner />}
      </PayScreen>
    )
  // paid or cancelled on the till meanwhile: never take the money again
  const unpaid = o.status === 'draft' || o.status === 'preorder_open' || o.status === 'preorder_ready'
  if (!unpaid && !pay.isPending)
    return (
      <PayScreen busy={false} onBack={toList}>
        <ErrorState message={o.status === 'paid' ? "Bu sotuv allaqachon to'langan" : 'Bu sotuv bekor qilingan'} />
      </PayScreen>
    )
  return (
    <PayScreen order={o} busy={pay.isPending} onBack={toList}>
      <PaymentForm
        touch
        order={o}
        methods={register.methods.filter((m) => m.is_active)}
        hasCustomer={o.customer_id !== null}
        pending={pay.isPending}
        error={uncertainMessage(pay.error)}
        onPay={(payments) => pay.mutate({ orderId: o.id, payments }, { onSuccess: setPaid })}
      />
    </PayScreen>
  )
}

function PayScreen({ order, busy, onBack, children }: { order?: Order; busy: boolean; onBack: () => void; children: ReactNode }) {
  const what = order && `${order.lines[0]?.variant_name ?? ''}${order.lines.length > 1 ? ` va yana ${order.lines.length - 1} ta` : ''}`
  // while the money is being taken there is no way back: the answer must be seen
  useBack(true, () => {
    if (!busy) onBack()
  })
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 bg-surface px-4 pt-3 pb-[calc(0.75rem+var(--tg-safe-area-inset-bottom,0px))]">
      <header className="flex items-center gap-2">
        {!hasBackButton() && (
          <button
            type="button"
            aria-label="Orqaga"
            disabled={busy}
            onClick={onBack}
            className="-ml-2 flex size-11 touch-manipulation items-center justify-center rounded-md text-ink active:bg-line-soft"
          >
            <IconChevronLeft size={24} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-ink">To'lov</h1>
          {what && <p className="truncate text-sm text-muted">{what}</p>}
        </div>
      </header>
      {children}
    </main>
  )
}

/** The money is taken: the change is the largest thing on the screen. */
function TgPaid({ order, onNext }: { order: Order; onNext: () => void }) {
  useBack(true, onNext)
  useEffect(() => haptic('success'), [])
  const pre = order.status === 'preorder_open' || order.status === 'preorder_ready'
  const change = order.change ? toTiyin(order.change) : 0n
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 bg-surface px-4 pt-6 pb-[calc(0.75rem+var(--tg-safe-area-inset-bottom,0px))]">
      <div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 text-center tabular-nums">
        <span className="flex size-20 items-center justify-center rounded-full bg-ok-soft text-ok">
          <IconCheck size={44} />
        </span>
        <h1 className="text-xl font-bold text-ink">{pre ? 'Depozit qabul qilindi' : "To'landi"}</h1>
        <p className="text-3xl font-bold tracking-tight text-ink">{formatMoney(pre ? order.deposit_total : order.amount_total)}</p>
        {change > 0n && (
          <p className="mt-2 flex flex-col rounded-lg bg-ok-soft px-6 py-3 font-semibold text-ok">
            <span className="text-sm">Qaytim</span>
            <span className="text-3xl">{formatMoney(change)}</span>
          </p>
        )}
        {pre && (
          <p className="text-sm text-muted">
            Olib ketishda to'lanadi: {formatMoney(toTiyin(order.amount_total) - toTiyin(order.deposit_total))}
          </p>
        )}
        {!pre && toTiyin(order.deposit_total) > 0n && (
          <p className="text-sm text-muted">Shundan oldin olingan depozit: {formatMoney(order.deposit_total)}</p>
        )}
        {!pre && toTiyin(order.due_amount) > 0n && <p className="text-sm font-semibold text-warn">Qarzga: {formatMoney(order.due_amount)}</p>}
        <p className="mt-2 text-sm text-muted">
          {order.number}
          <span className="block">Chek kerak bo'lsa, kompyuterdagi kassadan chiqariladi</span>
        </p>
      </div>
      <Button size="lg" className="h-14 text-lg font-semibold" onClick={onNext}>
        Yangi sotuv
      </Button>
    </main>
  )
}
