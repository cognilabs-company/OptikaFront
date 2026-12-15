import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { useMe, usePinLogin } from '@/api/auth'
import { useBranchEmployees } from '@/api/branches'
import { errorMessage } from '@/api/errors'
import type { Employee } from '@/api/types'
import { Alert, Button, PageSpinner, TextField } from '@/components/ui'
import { useCurrentBranch } from '@/lib/currentBranch'
import { POSITION_LABEL } from '@/lib/labels'

const schema = z.object({ pin: z.string().regex(/^\d{4,8}$/, "PIN 4–8 ta raqam") })
type Form = z.infer<typeof schema>

/** POS: the terminal stays logged in as the user; the employee at the till identifies with a PIN. */
export function PinPage() {
  const { branch } = useCurrentBranch()
  const me = useMe().data
  const employees = useBranchEmployees(branch?.id)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const pinLogin = usePinLogin()
  const navigate = useNavigate()
  const { register, handleSubmit, formState, reset } = useForm<Form>({ resolver: zodResolver(schema) })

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
    <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold text-ink">Xodim PIN bilan kirishi</h1>
        <p className="text-sm text-muted">
          {branch ? `${branch.name} filiali` : 'Filial tanlanmagan'}
          {current && ` · hozir: ${current.full_name}`}
        </p>
      </div>

      {employees.isPending && branch && <PageSpinner compact />}
      {employees.isError && <Alert>{errorMessage(employees.error)}</Alert>}
      {employees.isSuccess && withPin.length === 0 && (
        <p className="text-sm text-muted">Bu filialda PIN o'rnatilgan xodim yo'q.</p>
      )}

      {withPin.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3" aria-label="Xodimlar">
          {withPin.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => choose(e)}
                aria-pressed={selected?.id === e.id}
                className="w-full rounded-lg border border-line bg-surface p-4 text-left hover:border-coat aria-pressed:border-coat aria-pressed:ring-2 aria-pressed:ring-coat/30"
              >
                <span className="block font-medium text-ink">{e.full_name}</span>
                <span className="text-xs text-muted">{POSITION_LABEL[e.position]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected && (
        <form onSubmit={onSubmit} noValidate className="flex max-w-xs flex-col gap-3">
          {pinLogin.error && <Alert>{errorMessage(pinLogin.error)}</Alert>}
          <TextField
            key={selected.id}
            label={`${selected.full_name}: PIN`}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            error={formState.errors.pin?.message}
            {...register('pin')}
          />
          <Button type="submit" loading={pinLogin.isPending}>
            Kirish
          </Button>
        </form>
      )}
    </div>
  )
}
