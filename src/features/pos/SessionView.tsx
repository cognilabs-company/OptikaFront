import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useCancelDraft, useCashMove, useCloseSession, useSessionDrafts, useSessionSummary } from '@/api/pos'
import type { Register, Session, SessionSummary } from '@/api/types'
import { Alert, Button, PageSpinner, TextField } from '@/components/ui'
import { MoneyField } from '@/features/pos/MoneyField'
import { usePosUi } from '@/features/pos/posUi'
import { useCart } from '@/features/pos/cartStore'
import { isDecimal, normalizeAmount, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { formatDateTime, formatMoney } from '@/lib/format'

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
    <div className="grid gap-4 p-4 lg:grid-cols-2">
      <section className="rounded-lg border border-line bg-surface p-4" aria-labelledby="x-title">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="x-title" className="font-semibold text-ink">
            X-hisobot · {session.number}
          </h2>
          <Button variant="ghost" onClick={() => void summary.refetch()} loading={summary.isFetching}>
            Yangilash
          </Button>
        </div>
        {summary.isPending ? (
          <PageSpinner compact />
        ) : summary.isError ? (
          <Alert>{errorMessage(summary.error)}</Alert>
        ) : (
          <SummaryTable s={summary.data} />
        )}
      </section>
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
    <table className="w-full text-sm tabular-nums">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k} className="border-t border-line-soft">
            <th scope="row" className="py-1.5 text-left font-normal whitespace-pre text-muted">
              {k}
            </th>
            <td className="py-1.5 text-right font-medium text-ink">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

const cashSchema = z.object({
  direction: z.enum(['in', 'out']),
  amount,
  reason: z.string().trim().min(2, 'Sababini yozing').max(200),
})

function CashMoveForm({ sessionId }: { sessionId: string }) {
  const move = useCashMove(sessionId)
  const resetMove = move.reset
  const { register, handleSubmit, formState, reset } = useForm<
    z.input<typeof cashSchema>,
    unknown,
    z.output<typeof cashSchema>
  >({ resolver: zodResolver(cashSchema), defaultValues: { direction: 'out', amount: '', reason: '' } })
  const onSubmit = handleSubmit((v) => move.mutate(v, { onSuccess: () => reset() }))
  const onChange = () => {
    if (move.isSuccess) resetMove() // "Saqlandi" belongs to the previous entry
  }

  return (
    <form
      onSubmit={onSubmit}
      onChange={onChange}
      noValidate
      className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4"
    >
      <h2 className="font-semibold text-ink">Kassaga pul kiritish / olish</h2>
      {move.error && <Alert>{errorMessage(move.error)}</Alert>}
      {move.isSuccess && <p className="text-sm text-ok" role="status">Saqlandi</p>}
      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only">Yo'nalish</legend>
        <label className="flex items-center gap-1.5">
          <input type="radio" value="out" {...register('direction')} /> Olish (seyfga)
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" value="in" {...register('direction')} /> Kiritish
        </label>
      </fieldset>
      <MoneyField label="Summa (so'm)" error={formState.errors.amount?.message} {...register('amount')} />
      <TextField label="Sabab" error={formState.errors.reason?.message} {...register('reason')} />
      <Button type="submit" variant="secondary" loading={move.isPending}>
        Saqlash
      </Button>
    </form>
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

  const onSubmit = handleSubmit((v) => {
    const unsaved = useCart.getState().lines.length > 0 ? "\nSavatda to'lanmagan mahsulotlar bor, ular o'chadi." : ''
    if (!window.confirm(`${session.number} smenasini yopasizmi? Yopilgach, bu smenada sotuv qilib bo'lmaydi.${unsaved}`))
      return
    close.mutate({ counted_cash: v.counted_cash, note: v.note || undefined })
  })

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <h2 className="font-semibold text-ink">Smenani yopish (Z)</h2>
      {close.error && <Alert>{errorMessage(close.error)}</Alert>}
      <MoneyField
        label="Kassada sanalgan naqd (so'm)"
        error={formState.errors.counted_cash?.message}
        {...register('counted_cash')}
      />
      <TextField label="Izoh (ixtiyoriy)" {...register('note')} />
      <Button type="submit" loading={close.isPending}>
        Smenani yopish
      </Button>
    </form>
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

  const onCancel = (id: string, number: string) => {
    if (!window.confirm(`${number} qoralamasi bekor qilinsinmi?`)) return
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
            <span>
              {o.number} · {formatMoney(o.amount_total)}
              {o.id === cartDraftId && ' (joriy savat)'}
            </span>
            <Button variant="secondary" onClick={() => onCancel(o.id, o.number)} loading={cancel.isPending && cancel.variables === o.id} aria-label={`${o.number}: bekor qilish`}>
              Bekor qilish
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
