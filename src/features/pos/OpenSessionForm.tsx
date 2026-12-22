import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { errorDetails, errorMessage } from '@/api/errors'
import { fetchLastClosedSession, useLastClosedSession, useOpenSessionMutation } from '@/api/pos'
import type { Register, Session } from '@/api/types'
import { IconRegister } from '@/components/icons'
import { Alert, Button, Card, PageSpinner } from '@/components/ui'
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
})
type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

/** "50 000 so'm kam" / "50 000 so'm ko'p" against the last closing; null when equal or there is nothing to compare. */
function gap(cash: string, last: Session | null): string | null {
  if (last?.counted_cash == null || !isDecimal(cash) || cash.startsWith('-')) return null
  const d = toTiyin(cash) - toTiyin(last.counted_cash)
  return d === 0n ? null : `${formatMoney(d < 0n ? -d : d)} ${d < 0n ? 'kam' : "ko'p"}`
}

/** Opens a shift. The drawer should still hold what the last shift was closed with: that sum is offered. */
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
  const open = useOpenSessionMutation(reg.id)
  const { register, handleSubmit, formState, control } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: { opening_cash: lastFailed ? '' : formatAmountInput(toInputDecimal(last?.counted_cash, '0')) },
  })
  const diff = gap(normalizeAmount(useWatch({ control, name: 'opening_cash' })), last)

  const onSubmit = handleSubmit(async ({ opening_cash }) => {
    // asked again: another device may have used this till while the form stood open
    const now = await fetchLastClosedSession(reg.id).catch(() => last)
    const off = gap(opening_cash, now)
    if (off && now?.counted_cash != null) {
      const ok = await confirmAction({
        title: `Kassadagi naqd ${off}`,
        message: `Oxirgi yopilishda ${formatMoney(now.counted_cash)} qolgan, siz ${formatMoney(opening_cash)} kiritdingiz. Naqdni qayta sanang. Summa to'g'ri bo'lsa, farqni menejerga ayting: tizim uni alohida yozmaydi.`,
        confirmLabel: 'Ha, shu summa',
        cancelLabel: 'Qayta sanash',
        tone: 'danger',
      })
      if (!ok) return
    }
    open.mutate(opening_cash, {
      // the page moves on to that shift by itself (app/queryClient): say why the typed sum was not used
      onError: (err) => {
        if (errorDetails(err).session_id) toast.warning('Bu kassada smena allaqachon ochilgan ekan: shu smenaga o\'tildi')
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
        {last?.counted_cash != null && (
          <Alert tone="info">
            Oxirgi yopilishda kassada <strong className="whitespace-nowrap">{formatMoney(last.counted_cash)}</strong> qolgan
            {last.closed_at && <span className="mt-0.5 block text-xs">{formatDateTime(last.closed_at)}</span>}
          </Alert>
        )}
        {lastFailed && (
          <Alert tone="warn">Oxirgi yopilishdagi summani yuklab bo'lmadi. Naqdni sanab, o'zingiz kiriting.</Alert>
        )}
        {open.error && <Alert>{errorMessage(open.error)}</Alert>}
        <MoneyField
          label="Boshlang'ich naqd (so'm)"
          error={formState.errors.opening_cash?.message}
          {...register('opening_cash')}
        />
        {diff && <Alert tone="warn">Oxirgi yopilishdagidan {diff}. Naqdni qayta sanang.</Alert>}
        <Button type="submit" size="lg" loading={open.isPending || formState.isSubmitting}>
          Smenani ochish
        </Button>
      </form>
    </Card>
  )
}
