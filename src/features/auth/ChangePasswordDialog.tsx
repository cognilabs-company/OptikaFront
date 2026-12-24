import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'

import { useChangePassword } from '@/api/auth'
import { IconUser } from '@/components/icons'
import { SecretField } from '@/components/SecretField'
import { Checkbox } from '@/components/ui'
import { FormModal } from '@/features/settings/form'
import { PASSWORD_MIN, passwordProblem } from '@/lib/password'
import { toast } from '@/lib/toast'

const schema = z
  .object({
    current: z.string().min(1, 'Joriy parolni kiriting'),
    next: z.string().superRefine((v, ctx) => {
      const message = passwordProblem(v)
      if (message) ctx.addIssue({ code: 'custom', message })
    }),
    repeat: z.string(),
  })
  .refine((v) => v.next !== v.current, { path: ['next'], message: 'Yangi parol joriysidan farq qilsin' })
  .refine((v) => v.next === v.repeat, { path: ['repeat'], message: 'Parollar bir xil emas' })
type Form = z.infer<typeof schema>

/** Everyone changes their own password; the login itself stays. A forgotten one is still reset by the admin. */
export function ChangePasswordDialog({ login, onClose }: { login: string; onClose: () => void }) {
  const change = useChangePassword()
  const [shown, setShown] = useState(false)
  const { register, handleSubmit, formState } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { current: '', next: '', repeat: '' },
  })
  const e = formState.errors

  const submit = handleSubmit(({ current, next }) =>
    change.mutate(
      { current_password: current, new_password: next },
      {
        onSuccess: () => {
          toast.success('Parol almashtirildi')
          onClose()
        },
      },
    ),
  )

  return (
    <FormModal
      title="Parolni almashtirish"
      description="Login o'zgarmaydi, faqat parol almashadi"
      size="sm"
      dirty={formState.isDirty}
      pending={change.isPending}
      error={change.error}
      submitLabel="Almashtirish"
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <div className="flex items-center gap-3 rounded-md border border-line bg-paper px-3 py-2.5">
        <IconUser size={20} className="shrink-0 text-muted" />
        <div className="min-w-0">
          <p className="text-xs text-muted">Sizning loginingiz</p>
          <p className="text-base font-semibold break-words text-ink">{login}</p>
        </div>
      </div>
      <SecretField label="Joriy parol" shown={shown} error={e.current?.message} {...register('current')} />
      <SecretField
        label="Yangi parol"
        shown={shown}
        hint={`Kamida ${PASSWORD_MIN} ta belgi: raqam, harf yoki aralash`}
        error={e.next?.message}
        {...register('next')}
      />
      <SecretField label="Yangi parol yana bir marta" shown={shown} error={e.repeat?.message} {...register('repeat')} />
      <Checkbox label="Parolni ko'rsatish" checked={shown} onChange={(ev) => setShown(ev.target.checked)} />
    </FormModal>
  )
}
