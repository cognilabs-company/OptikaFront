import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useCancelDraft, useCashMove, useCloseSession, useSessionDrafts, useSessionSummary } from '@/api/pos'
import type { Register, Session, SessionSummary } from '@/api/types'
import { IconClock, IconCoins, IconReceipt, IconRefresh, IconWallet } from '@/components/icons'
import { Alert, Badge, Button, Card, CardHeader, ErrorState, SkeletonRows, StatCard, TextField } from '@/components/ui'
import { NUM, TD, WRAP } from '@/components/table'
import { MoneyField } from '@/features/pos/MoneyField'
import { usePosUi } from '@/features/pos/posUi'
import { useCart } from '@/features/pos/cartStore'
import { confirmAction } from '@/lib/confirm'
import { isDecimal, normalizeAmount, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { formatDateTime, formatMoney } from '@/lib/format'
import { toast } from '@/lib/toast'
import { ScrollArea } from '@/components/ScrollArea'

const amount = z
  .string()
  .transform(normalizeAmount)
  .refine((v) => isDecimal(v) && toTiyin(v) > 0n, 'Musbat summa kiriting')

export function SessionView({ register, session }: { register: Register; session: Session }) {
  const me = useMe().data
  const summary = useSessionSummary(session.id)
  const canManage = hasPerm(me, 'pos.session.manage')
  const canCash = hasPerm(me, 'treasury.cashier') || canManage

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card aria-labelledby="x-title">
        <CardHeader
          id="x-title"
          title={`X-hisobot · ${session.number}`}
          icon={<IconClock size={16} />}
          actions={
            <Button
              variant="secondary"
              size="sm"
              icon={<IconRefresh size={14} />}
              onClick={() => void summary.refetch()}
              loading={summary.isFetching}
            >
              Yangilash
            </Button>
          }
        />
        <div className="flex flex-col gap-4 p-4">
          {summary.isPending ? (
            <SkeletonRows rows={6} />
          ) : summary.isError ? (
            <ErrorState message={errorMessage(summary.error)} onRetry={() => void summary.refetch()} />
          ) : (
            <>
              <dl className="grid grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] gap-3">
                <StatCard
                  label="Sotuv"
                  value={formatMoney(summary.data.sales_total)}
                  hint={`${summary.data.orders} ta chek`}
                  icon={<IconReceipt size={18} />}
                />
                <StatCard
                  label="Qaytarishlar"
                  value={formatMoney(summary.data.returns_total)}
                  hint={`${summary.data.returns} ta`}
                  icon={<IconRefresh size={18} />}
                  tone="warn"
                />
                <StatCard
                  label="Kutilgan naqd"
                  value={formatMoney(summary.data.expected_cash)}
                  icon={<IconCoins size={18} />}
                  tone="ok"
                />
              </dl>
              <SummaryTable s={summary.data} />
            </>
          )}
        </div>
      </Card>
      <div className="flex flex-col gap-4">
        <DraftList sessionId={session.id} />
        {canCash && <CashMoveForm sessionId={session.id} />}
        {canManage && <CloseForm register={register} session={session} />}
      </div>
    </div>
  )
}

export function SummaryTable({ s }: { s: SessionSummary }) {
  const rows: [string, string][] = [
    ['Ochilgan', formatDateTime(s.session.opened_at)],
    ['Cheklar soni', String(s.orders)],
    ['Sotuv', formatMoney(s.sales_total)],
    ['Qaytarishlar', `${s.returns} · ${formatMoney(s.returns_total)}`],
    ...Object.entries(s.by_method).map(([k, v]): [string, string] => [`  ${k}`, formatMoney(v)]),
    ['Depozitlar', formatMoney(s.deposits)],
    ["Nasiya to'lovlari", formatMoney(s.debt_payments)],
    ['Kassaga kiritildi', formatMoney(s.cash_in)],
    ['Kassadan olindi', formatMoney(s.cash_out)],
    ["Boshlang'ich naqd", formatMoney(s.session.opening_cash)],
    ['Kutilgan naqd', formatMoney(s.expected_cash)],
  ]
  if (s.session.counted_cash !== null) rows.push(['Sanalgan naqd', formatMoney(s.session.counted_cash)])
  if (s.session.difference !== null) rows.push(['Farq', formatMoney(s.session.difference)])
  return (
    <ScrollArea className={`${WRAP} relative`}>
      <table className="w-full min-w-64 text-sm tabular-nums">
        <tbody className="[&>tr:last-child>*]:border-b-0">
          {rows.map(([k, v]) => (
            <tr key={k}>
              <th scope="row" className={`${TD} text-left font-normal whitespace-pre text-muted`}>
                {k}
              </th>
              <td className={`${TD} ${NUM} font-medium text-ink`}>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  )
}

const cashSchema = z.object({
  direction: z.enum(['in', 'out']),
  amount,
  reason: z.string().trim().min(2, 'Sababini yozing').max(200),
})

function CashMoveForm({ sessionId }: { sessionId: string }) {
  const move = useCashMove(sessionId)
  const { register, handleSubmit, formState, reset } = useForm<
    z.input<typeof cashSchema>,
    unknown,
    z.output<typeof cashSchema>
  >({ resolver: zodResolver(cashSchema), defaultValues: { direction: 'out', amount: '', reason: '' } })
  const onSubmit = handleSubmit((v) =>
    move.mutate(v, {
      onSuccess: () => {
        reset()
        toast.success(v.direction === 'in' ? 'Kassaga pul kiritildi' : 'Kassadan pul olindi')
      },
    }),
  )

  const seg =
    'flex h-8 cursor-pointer items-center rounded-full px-3.5 text-sm font-medium whitespace-nowrap text-muted has-checked:bg-surface has-checked:text-coat-strong has-checked:shadow-[0_0_0_1px_var(--color-line)] has-focus-visible:outline-2 has-focus-visible:outline-coat'
  return (
    <Card>
      <CardHeader title="Kassaga pul kiritish / olish" icon={<IconWallet size={16} />} />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 p-4">
        {move.error && <Alert>{errorMessage(move.error)}</Alert>}
        <fieldset>
          <legend className="sr-only">Yo'nalish</legend>
          <div className="inline-flex gap-1 rounded-full border border-line bg-paper p-1">
            <label className={seg}>
              <input type="radio" value="out" className="sr-only" {...register('direction')} /> Olish (seyfga)
            </label>
            <label className={seg}>
              <input type="radio" value="in" className="sr-only" {...register('direction')} /> Kiritish
            </label>
          </div>
        </fieldset>
        <MoneyField label="Summa (so'm)" error={formState.errors.amount?.message} {...register('amount')} />
        <TextField label="Sabab" error={formState.errors.reason?.message} {...register('reason')} />
        <Button type="submit" variant="secondary" loading={move.isPending} className="self-start">
          Saqlash
        </Button>
      </form>
    </Card>
  )
}

const closeSchema = z.object({
  counted_cash: z
    .string()
    .transform(normalizeAmount)
    .refine((v) => isDecimal(v) && toTiyin(v) >= 0n, "Summa noto'g'ri"),
  note: z.string().trim().max(500).optional(),
})

function CloseForm({ register: reg, session }: { register: Register; session: Session }) {
  const showClosed = usePosUi((s) => s.showClosed)
  const close = useCloseSession(reg.id, session.id, (z) => showClosed(reg.id, z))
  const { register, handleSubmit, formState } = useForm<
    z.input<typeof closeSchema>,
    unknown,
    z.output<typeof closeSchema>
  >({ resolver: zodResolver(closeSchema), defaultValues: { counted_cash: '', note: '' } })

  const onSubmit = handleSubmit(async (v) => {
    const unsaved = useCart.getState().lines.length > 0 ? " Savatda to'lanmagan mahsulotlar bor, ular o'chadi." : ''
    const ok = await confirmAction({
      title: `${session.number} smenasini yopasizmi?`,
      message: `Yopilgach, bu smenada sotuv qilib bo'lmaydi.${unsaved}`,
      confirmLabel: 'Ha, yopish',
      tone: 'danger',
    })
    if (!ok) return
    close.mutate({ counted_cash: v.counted_cash, note: v.note || undefined })
  })

  return (
    <Card className="border-danger-line">
      <CardHeader title="Smenani yopish (Z)" />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 p-4">
        <p className="text-sm text-muted">
          Kassadagi naqd pulni sanab, summani kiriting: keyingi smena shu summa bilan ochiladi. Seyfga topshiriladigan
          pulni avval «Olish (seyfga)» orqali yozing. Yopilgan smenani qayta ochib bo'lmaydi.
        </p>
        {close.error && <Alert>{errorMessage(close.error)}</Alert>}
        <MoneyField
          label="Kassada sanalgan naqd (so'm)"
          error={formState.errors.counted_cash?.message}
          {...register('counted_cash')}
        />
        <TextField label="Izoh (ixtiyoriy)" {...register('note')} />
        <Button type="submit" variant="destructive" loading={close.isPending} className="self-start">
          Smenani yopish
        </Button>
      </form>
    </Card>
  )
}

/** Drafts left by abandoned sales: listed so they can be cancelled; the shift can't close while they exist. */
function DraftList({ sessionId }: { sessionId: string }) {
  const drafts = useSessionDrafts(sessionId)
  const cancel = useCancelDraft(sessionId)
  const cartDraftId = useCart((s) => s.draft?.id)
  const dropDraft = useCart((s) => s.dropDraft)
  const items = drafts.data?.items ?? []
  if (drafts.isError) return <Alert>{errorMessage(drafts.error)}</Alert>
  if (items.length === 0) return null

  const onCancel = async (id: string, number: string) => {
    const ok = await confirmAction({
      title: 'Qoralama bekor qilinsinmi?',
      message: `${number} qoralamasi bekor qilinadi.`,
      confirmLabel: 'Ha, bekor qilish',
      tone: 'danger',
    })
    if (!ok) return
    cancel.mutate(id, { onSuccess: () => id === cartDraftId && dropDraft() })
  }

  return (
    <section className="rounded-lg border border-warn-line bg-warn-soft p-4" aria-labelledby="drafts-title">
      <h2 id="drafts-title" className="font-semibold text-warn">
        Yakunlanmagan sotuvlar ({items.length})
      </h2>
      <p className="mb-2 text-sm text-warn">Smenani yopishdan oldin ularni to'lang yoki bekor qiling.</p>
      {cancel.error && <Alert>{errorMessage(cancel.error)}</Alert>}
      <ul className="flex flex-col gap-2" aria-label="Qoralama buyurtmalar">
        {items.map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex flex-wrap items-center gap-2">
              <span>
                {o.number} · {formatMoney(o.amount_total)}
                {o.hold_label && ` · "${o.hold_label}"`}
                {o.id === cartDraftId && ' (joriy savat)'}
              </span>
              {o.held_at && <Badge tone="warn">Kutishda</Badge>}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void onCancel(o.id, o.number)}
              loading={cancel.isPending && cancel.variables === o.id}
              aria-label={`${o.number}: bekor qilish`}
            >
              Bekor qilish
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
