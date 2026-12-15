import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'

import { useLogin, useMe } from '@/api/auth'
import { errorMessage } from '@/api/errors'
import { IconBox, IconChart, IconEye, IconLens, IconRegister } from '@/components/icons'
import { Alert, Button, FullPageSpinner, TextField } from '@/components/ui'
import { ThemeToggle } from '@/components/ThemeToggle'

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
    <main className="relative grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <ThemeToggle className="absolute top-4 right-4 z-10" />
      <aside className="hidden flex-col justify-between bg-brand p-10 text-on-brand lg:flex">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-on-brand/15">
            <IconLens size={24} />
          </span>
          <span className="text-lg font-semibold">Optika ERP</span>
        </div>
        <div className="flex max-w-md flex-col gap-6">
          <p className="text-3xl leading-tight font-semibold">Optika tarmog'i uchun yagona ish tizimi</p>
          <ul className="flex flex-col gap-3 text-sm">
            {[
              { icon: <IconRegister size={18} />, text: "Kassa: sotuv, to'lov va smena hisobi" },
              { icon: <IconEye size={18} />, text: "Ko'riklar: ko'rik natijalari va retseptlar" },
              { icon: <IconBox size={18} />, text: "Ombor: qoldiq, kirim, inventarizatsiya, o'tkazmalar" },
              { icon: <IconChart size={18} />, text: 'Hisobotlar: savdo, ABC tahlil, ombor qiymati' },
            ].map((f) => (
              <li key={f.text} className="flex items-center gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-on-brand/15">
                  {f.icon}
                </span>
                {f.text}
              </li>
            ))}
          </ul>
        </div>
      </aside>
      <div className="flex items-center justify-center p-4">
        <form
          onSubmit={onSubmit}
          noValidate
          className="flex w-full max-w-sm flex-col gap-4 rounded-lg border border-line bg-surface p-6 sm:p-8"
          aria-labelledby="login-title"
        >
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2.5 lg:hidden">
              <span className="flex size-9 items-center justify-center rounded-lg bg-coat text-on-coat">
                <IconLens size={20} />
              </span>
              <span className="text-base font-semibold text-ink">Optika ERP</span>
            </div>
            <div>
              <h1 id="login-title" className="text-2xl font-semibold text-ink">
                Tizimga kirish
              </h1>
              <p className="mt-1 text-sm text-muted">Login va parolingizni kiriting</p>
            </div>
          </div>
          {/* the session check itself failed (server down, not "not logged in"): say so before anyone types */}
          {me.isError && !login.error && <Alert>{errorMessage(me.error)}</Alert>}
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
          <Button type="submit" size="lg" loading={login.isPending} className="w-full">
            Kirish
          </Button>
        </form>
      </div>
    </main>
  )
}
