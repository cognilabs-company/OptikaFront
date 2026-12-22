import { QueryClientProvider } from '@tanstack/react-query'
import { useEffect } from 'react'
import { NavLink, Outlet, ScrollRestoration, useMatch } from 'react-router-dom'

import { errorMessage, httpStatus } from '@/api/errors'
import { useTgMe } from '@/api/tg'
import { IconAlert, IconClose, IconPhone, IconUser, IconWallet, IconWrench } from '@/components/icons'
import { DocumentScrollbar } from '@/components/ScrollArea'
import { Button, ErrorState, FullPageSpinner } from '@/components/ui'

import { tgQueryClient } from './queryClient'
import { closeApp, getInitData, startTelegram } from './telegram'
import { TgMessage } from './TgMessage'

const NAV = [
  { to: '/tg-staff', label: 'Ishlar', icon: IconWrench },
  { to: '/tg-staff/balance', label: 'Balans', icon: IconWallet },
] as const

/** Who is this? Everything else is drawn only for a linked employee. */
function Gate() {
  const inTelegram = getInitData() !== ''
  const me = useTgMe(inTelegram)
  const onJob = useMatch('/tg-staff/jobs/:id') !== null
  const status = httpStatus(me.error)

  if (!inTelegram) {
    return (
      <TgMessage
        icon={<IconPhone size={24} />}
        title="Ilovani Telegram'dagi bot ichidan oching"
        text="Bu sahifa faqat xodimlar botidagi “Ilova” tugmasi orqali ishlaydi."
      />
    )
  }
  if (status === 401) {
    return (
      <TgMessage
        icon={<IconAlert size={24} />}
        title="Ilovani yopib, qayta oching"
        text={errorMessage(me.error)}
        action={
          <Button size="lg" icon={<IconClose size={18} />} onClick={closeApp}>
            Yopish
          </Button>
        }
      />
    )
  }
  if (status === 403) {
    return (
      <TgMessage
        icon={<IconUser size={24} />}
        title={errorMessage(me.error)}
        text="Kodni botga yuborgach, shu yerga qaytib tekshiring."
        action={
          <Button size="lg" loading={me.isFetching} onClick={() => void me.refetch()}>
            Qayta tekshirish
          </Button>
        }
      />
    )
  }
  if (me.isPending) return <FullPageSpinner />
  if (!me.data) {
    return (
      <main className="flex min-h-dvh flex-col justify-center p-4">
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      </main>
    )
  }

  const withNav = me.data.is_master && !onJob
  return (
    <>
      <Outlet context={me.data} />
      {withNav && (
        <nav
          aria-label="Bo'limlar"
          className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[var(--tg-safe-area-inset-bottom,0px)]"
        >
          <div className="mx-auto flex max-w-xl">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end
                className={({ isActive }) =>
                  `flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors focus-visible:-outline-offset-2 ${isActive ? 'text-coat-strong' : 'text-muted'}`
                }
              >
                <n.icon size={20} />
                {n.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </>
  )
}

export function TgApp() {
  useEffect(() => {
    const prev = document.title
    document.title = "Ko'z Nuri: xodimlar"
    const stop = startTelegram()
    return () => {
      document.title = prev
      stop()
    }
  }, [])

  return (
    <QueryClientProvider client={tgQueryClient}>
      <Gate />
      <DocumentScrollbar />
      <ScrollRestoration />
    </QueryClientProvider>
  )
}
