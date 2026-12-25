import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { useCancelDraft, useCashMove, useCloseSession, useSessionDrafts, useSessionSummary } from '@/api/pos'
import type { Order, Register, Session, SessionSummary } from '@/api/types'
import { IconClock, IconMinus, IconPlus, IconRefresh, IconWallet } from '@/components/icons'
import { Modal } from '@/components/Modal'
import { Alert, Button, Card, CardHeader, DeleteButton, ErrorState, SkeletonRows, TextField } from '@/components/ui'
import { NUM, WRAP } from '@/components/table'
import { MoneyField } from '@/features/pos/MoneyField'
import { usePosUi } from '@/features/pos/posUi'
import { useResumeCart } from '@/features/pos/resumeCart'
import { useCart } from '@/features/pos/cartStore'
import { confirmAction } from '@/lib/confirm'
import { formatAmountInput, fromTiyin, isDecimal, normalizeAmount, toInputDecimal, toTiyin } from '@/lib/money'
import { hasPerm } from '@/lib/permissions'
import { formatDateTime, formatDateTimeShort, formatMoney } from '@/lib/format'
import { toast } from '@/lib/toast'
import { ScrollArea } from '@/components/ScrollArea'

const amount = z
  .string()
  .transform(normalizeAmount)
  .refine((v) => isDecimal(v) && toTiyin(v) > 0n, 'Musbat summa kiriting')

/**
 * The open shift on one small screen (1024×768): what to do before and at closing on the right, the report on the
 * left; moving cash by hand is rare now, so it waits in a window.
 */
export function SessionView({
  register,
  session,
  onPay,
  onGoToSale,
  phone = false,
}: {
  register: Register
  session: Session
  onPay: (orderId: string) => void
  onGoToSale: () => void
  /** The cashier's own phone: the closing comes last, and it says that the shop's computer is closed with it */
  phone?: boolean
}) {
  const me = useMe().data
  const summary = useSessionSummary(session.id)
  const canManage = hasPerm(me, 'pos.session.manage')
  const canCash = hasPerm(me, 'treasury.cashier') || canManage
  const [moving, setMoving] = useState<'in' | 'out' | null>(null)

  return (
    <div className="grid items-start gap-3 md:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        {canCash && <CashCard cash={summary.data?.expected_cash} onMove={setMoving} />}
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
                aria-label="Yangilash"
                title="Yangilash"
              />
            }
          />
          <div className="flex flex-col gap-3 p-3">
            {summary.isPending ? (
              <SkeletonRows rows={6} />
            ) : summary.isError ? (
              <ErrorState message={errorMessage(summary.error)} onRetry={() => void summary.refetch()} />
            ) : (
              <SummaryTable s={summary.data} />
            )}
          </div>
        </Card>
      </div>
      <div className={`flex min-w-0 flex-col gap-3 ${phone ? '' : 'max-md:order-first'}`}>
        <DraftList register={register} session={session} onPay={onPay} onGoToSale={onGoToSale} />
        {canManage && <CloseForm register={register} session={session} phone={phone} />}
      </div>
      <Modal
        open={moving !== null}
        onClose={() => setMoving(null)}
        size="sm"
        title={moving === 'in' ? 'Kassaga pul kiritish' : 'Kassadan olish (seyfga)'}
        description={summary.data && `Kassada ${formatMoney(summary.data.expected_cash)} bo'lishi kerak`}
      >
        {moving && <CashMoveForm key={moving} sessionId={session.id} direction={moving} onDone={() => setMoving(null)} />}
      </Modal>
    </div>
  )
}

/** What the drawer should hold now, and the two ways to change it by hand: its own card, not a part of the report. */
function CashCard({ cash, onMove }: { cash: string | undefined; onMove: (direction: 'in' | 'out') => void }) {
  const moves = [
    { id: 'in', label: 'Kiritish', hint: 'Seyfdan kassaga', icon: IconPlus, tone: 'border-ok/40 bg-ok-soft text-ok hover:bg-ok-soft/70' },
    {
      id: 'out',
      label: 'Olish (seyfga)',
      hint: 'Kassadan seyfga',
      icon: IconMinus,
      tone: 'border-warn-line bg-warn-soft text-warn hover:bg-warn-soft/70',
    },
  ] as const
  return (
    <Card as="section" aria-labelledby="cash-title" className="flex flex-col gap-2.5 p-3">
      <div className="flex items-center gap-2">
        <IconWallet size={16} className="text-muted" />
        <h2 id="cash-title" className="text-sm font-semibold text-ink">
          Kassadagi naqd
        </h2>
        <strong className="ml-auto text-lg font-bold whitespace-nowrap text-ink tabular-nums">
          {cash === undefined ? '—' : formatMoney(cash)}
        </strong>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {moves.map(({ id, label, hint, icon: Icon, tone }) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-describedby={`cash-${id}`}
            onClick={() => onMove(id)}
            className={`flex min-h-12 touch-manipulation items-center gap-2 rounded-md border px-3 py-1.5 text-left transition-colors active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat ${tone}`}
          >
            <Icon size={18} className="shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold">{label}</span>
              <span id={`cash-${id}`} className="block truncate text-xs">
                {hint}
              </span>
            </span>
          </button>
        ))}
      </div>
    </Card>
  )
}

/** The Z report of the shift just closed, until the cashier has read it. */
export function ClosedShift({ z, onDone }: { z: SessionSummary; onDone: () => void }) {
  return (
    <Card className="mx-auto flex w-full max-w-md flex-col gap-4 p-4" aria-labelledby="z-title">
      <h2 id="z-title" className="text-lg font-semibold text-ink">
        Smena yopildi: {z.session.number} <span className="whitespace-nowrap">(Z-hisobot)</span>
      </h2>
      <SummaryTable s={z} />
      <Button onClick={onDone} autoFocus>
        Tushunarli
      </Button>
    </Card>
  )
}

/**
 * Each row shares its width by itself (flex), so the longest sum does not squeeze every label: nothing scrolls sideways
 * on a phone. A flex table loses its meaning for screen readers, hence the roles written out below.
 */
const ROW =
  'flex min-h-7 items-center justify-between gap-3 border-b border-line-soft px-3 py-1 last:border-b-0 [@media(min-height:800px)]:min-h-8 [@media(min-height:900px)]:min-h-10'

const NOTE = 'Farq sababi' // free text: it wraps, a sum never does

const EXPECTED = 'Kutilgan naqd' // the figure the closing is checked against: it stands out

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
  ]
  if (s.session.opening_diff !== null && toTiyin(s.session.opening_diff) !== 0n) {
    rows.push(['Ochilishdagi farq', formatMoney(s.session.opening_diff)])
    if (s.session.opening_note) rows.push([NOTE, s.session.opening_note])
  }
  rows.push([EXPECTED, formatMoney(s.expected_cash)])
  if (s.session.counted_cash !== null) rows.push(['Sanalgan naqd', formatMoney(s.session.counted_cash)])
  if (s.session.difference !== null) rows.push(['Farq', formatMoney(s.session.difference)])
  if (s.session.handed_over !== null) rows.push(['Seyfga topshirildi', formatMoney(s.session.handed_over)])
  if (s.session.left_cash !== null) rows.push(['Kassada qoldi', formatMoney(s.session.left_cash)])
  return (
    <ScrollArea className={`${WRAP} relative`}>
      <table role="table" className="block text-sm tabular-nums">
        <tbody role="rowgroup" className="block">
          {rows.map(([k, v]) => (
            <tr key={k} role="row" className={`${ROW} ${k === EXPECTED ? 'bg-coat-soft' : ''}`}>
              <th
                scope="row"
                role="rowheader"
                className={`min-w-0 text-left font-normal wrap-anywhere whitespace-pre-wrap ${k === EXPECTED ? 'text-coat-strong' : 'text-muted'}`}
              >
                {k}
              </th>
              <td
                role="cell"
                className={`${NUM} ${k === NOTE ? 'min-w-0 wrap-anywhere' : 'shrink-0 whitespace-nowrap'} ${k === EXPECTED ? 'text-base font-bold text-coat-strong' : 'font-medium text-ink'}`}
              >
                {v}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  )
}

const cashSchema = z.object({
  amount,
  reason: z.string().trim().min(2, 'Sababini yozing').max(200),
})

function CashMoveForm({ sessionId, direction, onDone }: { sessionId: string; direction: 'in' | 'out'; onDone: () => void }) {
  const move = useCashMove(sessionId)
  const { register, handleSubmit, formState } = useForm<
    z.input<typeof cashSchema>,
    unknown,
    z.output<typeof cashSchema>
  >({ resolver: zodResolver(cashSchema), defaultValues: { amount: '', reason: '' } })
  const onSubmit = handleSubmit((v) =>
    move.mutate(
      { ...v, direction },
      {
        onSuccess: () => {
          toast.success(direction === 'in' ? 'Kassaga pul kiritildi' : 'Kassadan pul olindi')
          onDone()
        },
      },
    ),
  )
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <MoneyField autoFocus label="Summa (so'm)" error={formState.errors.amount?.message} {...register('amount')} />
      <TextField label="Sabab" error={formState.errors.reason?.message} {...register('reason')} />
      <Button type="submit" size="lg" loading={move.isPending}>
        {direction === 'in' ? 'Kiritish' : 'Olish'}
      </Button>
    </form>
  )
}

const cashSum = z
  .string()
  .transform(normalizeAmount)
  .refine((v) => isDecimal(v) && toTiyin(v) >= 0n, "Summa noto'g'ri")

const closeSchema = z
  .object({ counted_cash: cashSum, left_cash: cashSum, note: z.string().trim().max(500).optional() })
  .refine((v) => !isDecimal(v.counted_cash) || !isDecimal(v.left_cash) || toTiyin(v.left_cash) <= toTiyin(v.counted_cash), {
    path: ['left_cash'],
    message: "Sanalgan naqddan ko'p qoldirib bo'lmaydi",
  })

/** The shift's expected cash as the ready answer of the form; a drawer can't hold less than nothing. */
const offeredCash = (expected: string) => (expected.startsWith('-') ? '0' : formatAmountInput(toInputDecimal(expected, '0')))

const tiyinOr = (raw: string | undefined) => {
  const v = normalizeAmount(raw ?? '')
  return isDecimal(v) && !v.startsWith('-') ? toTiyin(v) : null
}

/** "5 000 so'm kam" / "5 000 so'm ko'p" than the shift should hold; null when it matches. */
function offBy(counted: bigint, expected: string): string | null {
  const d = counted - toTiyin(expected)
  return d === 0n ? null : `${formatMoney(fromTiyin(d < 0n ? -d : d))} ${d < 0n ? 'kam' : "ko'p"}`
}

/**
 * Both sums are ready: the counted cash follows what the shift expects until the cashier types their own count, and
 * nothing stays in the drawer. What is not left there goes to the safe by itself.
 */
function CloseForm({ register: reg, session, phone }: { register: Register; session: Session; phone: boolean }) {
  const summary = useSessionSummary(session.id)
  const expected = summary.data?.expected_cash
  const showClosed = usePosUi((s) => s.showClosed)
  const close = useCloseSession(reg.id, session.id, (z) => showClosed(reg.id, z))
  const { register, handleSubmit, formState, control, setError } = useForm<
    z.input<typeof closeSchema>,
    unknown,
    z.output<typeof closeSchema>
  >({
    resolver: zodResolver(closeSchema),
    defaultValues: { counted_cash: '', left_cash: '0', note: '' },
    values: { counted_cash: expected === undefined ? '' : offeredCash(expected), left_cash: '0', note: '' },
    resetOptions: { keepDirtyValues: true },
  })
  const [countedRaw, leftRaw] = useWatch({ control, name: ['counted_cash', 'left_cash'] })
  const counted = tiyinOr(countedRaw)
  const left = tiyinOr(leftRaw)
  const off = counted !== null && expected !== undefined ? offBy(counted, expected) : null
  const typed = formState.dirtyFields.counted_cash === true

  const onSubmit = handleSubmit(async (v) => {
    // another screen may have sold on this shift since: an untouched sum must be today's, not the one drawn earlier
    const now = await summary.refetch()
    if (now.isError || !now.data) {
      toast.error(errorMessage(now.error))
      return
    }
    const cash = typed ? v.counted_cash : normalizeAmount(offeredCash(now.data.expected_cash))
    const handed = toTiyin(cash) - toTiyin(v.left_cash)
    if (handed < 0n) {
      setError('left_cash', { message: "Sanalgan naqddan ko'p qoldirib bo'lmaydi" })
      return
    }
    const diff = offBy(toTiyin(cash), now.data.expected_cash)
    const diffText = diff ? ` Naqd kutilganidan ${diff}: ${diff.endsWith('kam') ? 'kamomad' : 'ortiqcha'} bo'lib yoziladi.` : ''
    const unsaved = useCart.getState().lines.length > 0 ? " Savatda to'lanmagan mahsulotlar bor, ular o'chadi." : ''
    const both = phone ? ' Smena kompyuterdagi kassada ham yopiladi.' : ''
    const ok = await confirmAction({
      title: `${session.number} smenasini yopasizmi?`,
      message: `Seyfga ${formatMoney(fromTiyin(handed))} topshiriladi, kassada ${formatMoney(v.left_cash)} qoladi.${diffText} Yopilgach, bu smenada sotuv qilib bo'lmaydi.${both}${unsaved}`,
      confirmLabel: 'Ha, yopish',
      tone: 'danger',
    })
    if (!ok) return
    close.mutate({
      counted_cash: cash,
      left_cash: v.left_cash,
      expected_cash_seen: now.data.expected_cash,
      note: v.note || undefined,
    })
  })

  return (
    <Card className="border-danger-line">
      <CardHeader title="Smenani yopish (Z)" />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 p-4">
        <p className="text-sm text-muted">
          Kun puli seyfga o'zi topshiriladi. Naqdni sanagan bo'lsangiz, o'z summangizni yozing.
        </p>
        <div className="grid grid-cols-2 items-start gap-3">
          <MoneyField
            label="Sanalgan naqd (so'm)"
            error={formState.errors.counted_cash?.message}
            {...register('counted_cash')}
          />
          <MoneyField
            label="Kassada qoladi (so'm)"
            error={formState.errors.left_cash?.message}
            {...register('left_cash')}
          />
        </div>
        {off && <Alert tone="warn">Kutilgan naqddan {off}. Bu farq hisobga yoziladi.</Alert>}
        <TextField label="Izoh (ixtiyoriy)" {...register('note')} />
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-paper px-3 py-2.5">
          <p className="flex flex-col tabular-nums">
            <span className="text-xs text-muted">Seyfga topshiriladi</span>
            <output className="text-xl font-semibold whitespace-nowrap text-ink">
              {counted !== null && left !== null && counted >= left ? formatMoney(fromTiyin(counted - left)) : '—'}
            </output>
          </p>
          <Button type="submit" size="lg" variant="destructive" loading={close.isPending || formState.isSubmitting}>
            Smenani yopish
          </Button>
        </div>
      </form>
    </Card>
  )
}

/** Unpaid sales of the shift: it can't close while they exist, so each is finished (or cancelled) right from here. */
function DraftList({
  register,
  session,
  onPay,
  onGoToSale,
}: {
  register: Register
  session: Session
  onPay: (orderId: string) => void
  onGoToSale: () => void
}) {
  const drafts = useSessionDrafts(session.id)
  const cancel = useCancelDraft(session.id)
  const { resumeCart, resumingId } = useResumeCart(register, session, onGoToSale)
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
  // the cart's own draft is finished on the Sale tab, a held one goes back into the cart, any other is paid as it is
  const next = (o: Order): [string, () => void] =>
    o.id === cartDraftId
      ? ["Savatga o'tish", onGoToSale]
      : o.held_at
        ? ['Davom ettirish', () => void resumeCart(o)]
        : ["To'lash", () => onPay(o.id)]
  const busy = cancel.isPending || resumingId !== null

  return (
    <section className="rounded-lg border border-warn-line bg-warn-soft p-3" aria-labelledby="drafts-title">
      <h2 id="drafts-title" className="text-sm font-semibold text-warn">
        Yakunlanmagan sotuvlar ({items.length})
      </h2>
      <p className="mb-2 text-xs text-warn">Smenani yopishdan oldin to'lang yoki bekor qiling.</p>
      <ScrollArea className="relative max-h-32 overflow-y-auto">
        <ul className="flex flex-col divide-y divide-warn-line" aria-label="Qoralama buyurtmalar">
          {items.map((o) => {
            const [label, go] = next(o)
            const more = o.lines.length > 1 ? ` va yana ${o.lines.length - 1} ta` : ''
            const what = o.hold_label || o.customer_name || `${o.lines[0]?.variant_name ?? ''}${more}`
            return (
              <li key={o.id} className="flex items-center gap-2 py-1.5 text-sm">
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <strong className="font-semibold whitespace-nowrap text-ink tabular-nums">
                      {formatMoney(o.amount_total)}
                    </strong>
                    <span className="truncate text-xs text-ink" title={what}>
                      {what}
                    </span>
                  </span>
                  <span className="block truncate text-xs text-muted tabular-nums">
                    {formatDateTimeShort(o.created_at)} · {o.number}
                  </span>
                </span>
                <Button size="sm" onClick={go} loading={resumingId === o.id} disabled={busy && resumingId !== o.id}>
                  {label}
                </Button>
                <DeleteButton
                  onClick={() => void onCancel(o.id, o.number)}
                  disabled={busy}
                  title="Bekor qilish"
                  aria-label={`${o.number}: bekor qilish`}
                />
              </li>
            )
          })}
        </ul>
      </ScrollArea>
    </section>
  )
}
