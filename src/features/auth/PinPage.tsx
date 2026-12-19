import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { useMe, usePinLogin } from '@/api/auth'
import { useBranchEmployees } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import type { Employee } from '@/api/types'
import { IconUser } from '@/components/icons'
import { Alert, Button, EmptyState, PageHeader, PageSpinner, TextField } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { POSITION_LABEL } from '@/lib/labels'

const schema = z.object({ pin: z.string().regex(/^\d{4,8}$/, "PIN 4–8 ta raqam") })
type Form = z.infer<typeof schema>

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}

/** POS: the terminal stays logged in as the user; the employee at the till identifies with a PIN. */
export function PinPage() {
  const { branch } = useCurrentBranch()
  const me = useMe().data
  const employees = useBranchEmployees(branch?.id)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const pinLogin = usePinLogin()
  const navigate = useNavigate()
  const { register, handleSubmit, formState, reset, getValues, setValue } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { pin: '' },
  })

  const pressDigit = (d: string) => {
    const cur = getValues('pin') ?? ''
    if (cur.length >= 8) return
    pinLogin.reset()
    setValue('pin', cur + d, { shouldValidate: formState.isSubmitted })
  }
  const backspace = () => {
    const cur = getValues('pin') ?? ''
    if (!cur) return
    setValue('pin', cur.slice(0, -1), { shouldValidate: formState.isSubmitted })
  }
  const clearPin = () => {
    pinLogin.reset()
    setValue('pin', '', { shouldValidate: false })
  }

  const withPin = employees.data?.items.filter((e) => e.has_pin) ?? []
  const current = withPin.find((e) => e.id === me?.employee_id)
  // derived: switching branch replaces the list, and an employee of another branch is no longer selectable
  const selected = withPin.find((e) => e.id === selectedId) ?? null

  const choose = (e: Employee) => {
    setSelectedId(e.id)
    pinLogin.reset()
    reset({ pin: '' })
  }

  const onSubmit = handleSubmit(({ pin }) => {
    if (!selected) return
    pinLogin.mutate(
      { employee_id: selected.id, pin },
      {
        onSuccess: () => void navigate('/', { replace: true }),
        onError: () => reset({ pin: '' }),
      },
    )
  })

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5 p-4 sm:p-6">
      <PageHeader
        title="Xodim PIN bilan kirishi"
        subtitle={
          <>
            {branch ? `${branch.name} filiali` : 'Filial tanlanmagan'}
            {current && ` · hozir: ${current.full_name}`}
          </>
        }
      />

      {employees.isPending && branch && <PageSpinner compact />}
      {employees.isError && <Alert>{errorMessage(employees.error)}</Alert>}
      {employees.isSuccess && withPin.length === 0 && (
        <EmptyState
          icon={<IconUser size={22} />}
          title="PIN o'rnatilgan xodim yo'q"
          hint="Bu filialda PIN o'rnatilgan xodim yo'q."
        />
      )}

      {withPin.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 md:grid-cols-3" aria-label="Xodimlar">
          {withPin.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => choose(e)}
                aria-pressed={selected?.id === e.id}
                className="group flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-3 text-left transition-colors hover:border-field aria-pressed:border-coat aria-pressed:bg-coat-soft aria-pressed:ring-2 aria-pressed:ring-coat/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
              >
                <span
                  aria-hidden="true"
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-coat-soft text-sm font-semibold text-coat-strong group-aria-pressed:bg-coat group-aria-pressed:text-on-coat"
                >
                  {initials(e.full_name)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">{e.full_name}</span>
                  <span className="block text-xs text-muted">{POSITION_LABEL[e.position]}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <form
          onSubmit={onSubmit}
          noValidate
          className="flex w-full max-w-sm flex-col gap-3 rounded-lg border border-line bg-surface p-4"
        >
          {pinLogin.error && <Alert>{errorMessage(pinLogin.error)}</Alert>}
          <TextField
            key={selected.id}
            label={`${selected.full_name}: PIN`}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            className="h-14 text-center text-2xl tracking-[0.4em] tabular-nums"
            error={formState.errors.pin?.message}
            {...register('pin')}
          />
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Raqamli klaviatura">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pressDigit(d)}
                className="h-14 touch-manipulation rounded-md border border-line bg-paper text-xl font-semibold text-ink tabular-nums transition-colors select-none hover:border-coat hover:bg-coat-soft active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={clearPin}
              className="h-14 touch-manipulation rounded-md border border-line bg-paper text-sm font-medium text-muted transition-colors select-none hover:border-danger hover:bg-danger-soft hover:text-danger active:scale-95"
            >
              Tozalash
            </button>
            <button
              type="button"
              onClick={() => pressDigit('0')}
              className="h-14 touch-manipulation rounded-md border border-line bg-paper text-xl font-semibold text-ink tabular-nums transition-colors select-none hover:border-coat hover:bg-coat-soft active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-coat"
            >
              0
            </button>
            <button
              type="button"
              onClick={backspace}
              aria-label="Oxirgi raqamni o'chirish"
              className="h-14 touch-manipulation rounded-md border border-line bg-paper text-lg font-semibold text-ink transition-colors select-none hover:border-field hover:bg-line-soft active:scale-95"
            >
              ←
            </button>
          </div>
          <Button type="submit" size="lg" loading={pinLogin.isPending} className="h-13 w-full touch-manipulation text-lg font-semibold">
            Kirish
          </Button>
        </form>
      )}
    </div>
  )
}
