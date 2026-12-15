import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { useLogin, useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { Alert, Button, FullPageSpinner, TextField } from '@/components/ui'

const schema = z.object({
  login: z.string().trim().min(1, 'Loginni kiriting').max(64),
  password: z.string().min(1, 'Parolni kiriting').max(128),
})
type Form = z.infer<typeof schema>

/** Only same-app paths: an attacker-supplied "from" must not redirect off-site. */
function safeFrom(state: unknown): string {
  const from = (state as { from?: unknown } | null)?.from
  if (typeof from !== 'string' || !from.startsWith('/') || from.includes('\\')) return '/'
  const url = new URL(from, window.location.origin)
  return url.origin === window.location.origin ? url.pathname + url.search : '/'
}

export function LoginPage() {
  const me = useMe()
  const login = useLogin()
  const navigate = useNavigate()
  const location = useLocation()
  const from = safeFrom(location.state)
  const { register, handleSubmit, formState } = useForm<Form>({ resolver: zodResolver(schema) })

  if (me.isPending) return <FullPageSpinner />
  if (me.data) return <Navigate to={from} replace />

  const onSubmit = handleSubmit((values) =>
    login.mutate(values, { onSuccess: () => void navigate(from, { replace: true }) }),
  )

  return (
    <main className="flex min-h-dvh items-center justify-center bg-paper p-4">
      <form
        onSubmit={onSubmit}
        noValidate
        className="flex w-full max-w-sm flex-col gap-4 rounded-lg border border-line bg-surface p-6"
        aria-labelledby="login-title"
      >
        <div>
          <h1 id="login-title" className="text-xl font-semibold text-ink">
            Optika ERP
          </h1>
          <p className="text-sm text-muted">Tizimga kirish</p>
        </div>
        {login.error && <Alert>{errorMessage(login.error)}</Alert>}
        <TextField
          label="Login"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          error={formState.errors.login?.message}
          {...register('login')}
        />
        <TextField
          label="Parol"
          type="password"
          autoComplete="current-password"
          error={formState.errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" loading={login.isPending}>
          Kirish
        </Button>
      </form>
    </main>
  )
}
