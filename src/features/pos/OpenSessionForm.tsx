import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { errorDetails } from '@/api/errors'
import { toastMutationError } from '@/api/mutationErrors'
import { fetchLastClosedSession, useLastClosedSession, useOpenSessionMutation } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { IconRegister } from '@/components/icons'
import { Alert, Button, Card, PageSpinner, TextField } from '@/components/ui'
import { MoneyField } from '@/features/pos/MoneyField'
import { confirmAction } from '@/lib/confirm'
import { formatDateTime, formatMoney } from '@/lib/format'
import { formatAmountInput, isDecimal, normalizeAmount, toInputDecimal, toTiyin } from '@/lib/money'
import { toast } from '@/lib/toast'

const schema = z.object({
  opening_cash: z
    .string()
    .transform(normalizeAmount)
    .refine((v) => v !== '', "Summani kiriting (kassa bo'sh bo'lsa, 0)")
    .refine((v) => v === '' || (isDecimal(v) && !v.startsWith('-')), "Summa noto'g'ri"),
  opening_note: z.string().trim().max(500),
})
type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

/** "50 000 so'm kam" / "50 000 so'm ko'p" against what was left in the drawer; null when equal or nothing to compare. */
function gap(cash: string, last: Session | null): string | null {
  if (last?.left_cash == null || !isDecimal(cash) || cash.startsWith('-')) return null
  const d = toTiyin(cash) - toTiyin(last.left_cash)
  return d === 0n ? null : `${formatMoney(d < 0n ? -d : d)} ${d < 0n ? 'kam' : "ko'p"}`
}

/** Opens a shift. The drawer should still hold what the last shift left in it (the rest went to the safe): offered. */
export function OpenSessionForm({ register: reg }: { register: Register }) {
  const last = useLastClosedSession(reg.id)
  if (last.isPending) return <PageSpinner />
  return <OpenForm key={reg.id} register={reg} last={last.data ?? null} lastFailed={last.isLoadingError} />
}

function OpenForm({
  register: reg,
  last,
  lastFailed,
}: {
  register: Register
  last: Session | null
  lastFailed: boolean
}) {
  const open = useOpenSessionMutation(reg.id, (s) => {
    if (s.opening_diff !== null && toTiyin(s.opening_diff) !== 0n) {
      toast.warning(`Ochilishdagi farq: ${formatMoney(s.opening_diff)}${s.opening_note ? ` (${s.opening_note})` : ''}`)
    } else if (last?.left_cash != null && toTiyin(s.opening_cash) !== toTiyin(last.left_cash)) {
      toast.info(`Boshlang'ich naqd ${formatMoney(s.opening_cash)}: smenalar orasida g'aznachi pulni o'zgartirgan`)
    }
  })
  const { register, handleSubmit, formState, control } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: {
      // a close that did not say what it left (before left_cash existed) is no guide: empty, not a guess
      opening_cash: lastFailed || (last && last.left_cash === null) ? '' : formatAmountInput(toInputDecimal(last?.left_cash, '0')),
      opening_note: '',
    },
  })
  const diff = gap(normalizeAmount(useWatch({ control, name: 'opening_cash' })), last)

  const touched = formState.dirtyFields.opening_cash === true

  const onSubmit = handleSubmit(async ({ opening_cash, opening_note }) => {
    // asked again: another device may have used this till while the form stood open
    const now = await fetchLastClosedSession(reg.id).catch(() => last)
    const off = gap(opening_cash, now)
    if (off && now?.left_cash != null) {
      const ok = await confirmAction({
        title: `Kassadagi naqd ${off}`,
        message: `Oxirgi yopilishda kassada ${formatMoney(now.left_cash)} qoldirilgan, siz ${formatMoney(opening_cash)} kiritdingiz. Tasdiqlasangiz, farq hisobga ${off.endsWith('kam') ? 'kamomad' : 'ortiqcha'} bo'lib yoziladi.`,
        confirmLabel: 'Ha, shu summa',
        cancelLabel: 'Qayta sanash',
        tone: 'danger',
      })
      if (!ok) return
    }
    // the offered sum left as it is: the server also knows what the treasury moved since, so it fills the sum in
    const offered = !touched && now?.left_cash != null && off === null
    open.mutate(offered ? {} : { opening_cash, opening_note: (off && opening_note) || undefined }, {
      // the page moves on to that shift by itself (app/queryClient): say why the typed sum was not used
      onError: (err) => {
        if (errorDetails(err).session_id) toast.warning('Bu kassada smena allaqachon ochilgan ekan: shu smenaga o\'tildi')
        else toastMutationError(err)
      },
    })
  })

  return (
    <Card className="mx-auto w-full max-w-sm p-4">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-coat-soft text-coat">
            <IconRegister size={20} />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-ink">{reg.name}: smena ochish</h2>
            <p className="text-sm text-muted">Kassadagi naqd pulni sanab, summani kiriting</p>
          </div>
        </div>
        {last?.left_cash != null && (
          <Alert tone="info">
            Oxirgi yopilishda kassada <strong className="whitespace-nowrap">{formatMoney(last.left_cash)}</strong> qoldirilgan
            {last.closed_at && <span className="mt-0.5 block text-xs">{formatDateTime(last.closed_at)}</span>}
          </Alert>
        )}
        {lastFailed && (
          <Alert tone="warn">Oxirgi yopilishdagi summani yuklab bo'lmadi. Naqdni sanab, o'zingiz kiriting.</Alert>
        )}
        <MoneyField
          label="Boshlang'ich naqd (so'm)"
          error={formState.errors.opening_cash?.message}
          {...register('opening_cash')}
        />
        {diff && (
          <>
            <Alert tone="warn">Oxirgi yopilishdagidan {diff}. Bu farq hisobga yoziladi.</Alert>
            <TextField label="Farq sababi (ixtiyoriy)" maxLength={500} {...register('opening_note')} />
          </>
        )}
        <Button type="submit" size="lg" loading={open.isPending || formState.isSubmitting}>
          Smenani ochish
        </Button>
      </form>
    </Card>
  )
}
