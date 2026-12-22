import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { errorDetails, errorMessage } from '@/api/errors'
import { useOpenSessionMutation } from '@/api/pos'
import type { Register } from '@/api/types'
import { IconRegister } from '@/components/icons'
import { Alert, Button, Card } from '@/components/ui'
import { MoneyField } from '@/features/pos/MoneyField'
import { isDecimal, normalizeAmount } from '@/lib/money'
import { toast } from '@/lib/toast'

const schema = z.object({
  opening_cash: z
    .string()
    .transform(normalizeAmount)
    .refine((v) => v === '' || (isDecimal(v) && !v.startsWith('-')), "Summa noto'g'ri"),
})
type FormIn = z.input<typeof schema>
type FormOut = z.output<typeof schema>

export function OpenSessionForm({ register: reg }: { register: Register }) {
  const open = useOpenSessionMutation(reg.id)
  const { register, handleSubmit, formState } = useForm<FormIn, unknown, FormOut>({
    resolver: zodResolver(schema),
    defaultValues: { opening_cash: '0' },
  })
  const onSubmit = handleSubmit(({ opening_cash }) =>
    open.mutate(opening_cash || '0', {
      // the page moves on to that shift by itself (app/queryClient): say why the typed sum was not used
      onError: (err) => {
        if (errorDetails(err).session_id) toast.warning('Bu kassada smena allaqachon ochilgan ekan: shu smenaga o\'tildi')
      },
    }),
  )

  return (
    <Card className="mx-auto w-full max-w-sm p-4">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-coat-soft text-coat">
            <IconRegister size={20} />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-ink">{reg.name}: smena ochish</h2>
            <p className="text-sm text-muted">Kassadagi boshlang'ich naqd pulni kiriting</p>
          </div>
        </div>
        {open.error && <Alert>{errorMessage(open.error)}</Alert>}
        <MoneyField
          label="Boshlang'ich naqd (so'm)"
          error={formState.errors.opening_cash?.message}
          {...register('opening_cash')}
        />
        <Button type="submit" size="lg" loading={open.isPending}>
          Smenani ochish
        </Button>
      </form>
    </Card>
  )
}
