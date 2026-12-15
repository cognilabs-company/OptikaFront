import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { errorMessage } from '@/api/errors'
import { useOpenSessionMutation } from '@/api/pos'
import type { Register } from '@/api/types'
import { Alert, Button } from '@/components/ui'
import { MoneyField } from '@/features/pos/MoneyField'
import { isDecimal, normalizeAmount } from '@/lib/money'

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
  const onSubmit = handleSubmit(({ opening_cash }) => open.mutate(opening_cash || '0'))

  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto flex max-w-sm flex-col gap-4 p-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">{reg.name}: smena ochish</h1>
        <p className="text-sm text-muted">Kassadagi boshlang'ich naqd pulni kiriting</p>
      </div>
      {open.error && <Alert>{errorMessage(open.error)}</Alert>}
      <MoneyField label="Boshlang'ich naqd (so'm)" error={formState.errors.opening_cash?.message} {...register('opening_cash')} />
      <Button type="submit" loading={open.isPending}>
        Smenani ochish
      </Button>
    </form>
  )
}
